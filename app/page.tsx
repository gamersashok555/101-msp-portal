
"use client";

import PortalIcon from "@/components/PortalIcon";

import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";
import NewYearTheme, { SnowCap } from "@/components/NewYearTheme";
import NotificationBell from "@/components/NotificationBell";
import Link from "next/link";

import type { KmbTarget } from "@/lib/kmb";
import { KMB_ENABLED } from "@/lib/features";
import styles from "./profile.module.css";
import homeStyles from "./home-dashboard.module.css";

function SectionLoading() {
  return <p role="status" aria-live="polite">Загрузка раздела…</p>;
}

const PublicSections = dynamic(() => import("@/components/PublicSections"), { loading: SectionLoading });
const PublicKmbApplication = dynamic(() => import("@/components/kmb/PublicKmbApplication"), { loading: SectionLoading });
const Personnel = dynamic(() => import("@/components/Personnel"), { loading: SectionLoading });
const Training = dynamic(() => import("@/components/Training"), { loading: SectionLoading });
const Documents = dynamic(() => import("@/components/Documents"), { loading: SectionLoading });
const Management = dynamic(() => import("@/components/Management"), { loading: SectionLoading });
const NotificationCenter = dynamic(() => import("@/components/NotificationCenter"), { loading: SectionLoading });
const UserProfile = dynamic(() => import("@/components/UserProfile"), { loading: SectionLoading });

const publicSections: string[] = ["Главная", "Личный состав", "Учебная часть", "Документооборот"];

const sections = [
  { icon: "home", name: "Главная" },
  { icon: "users", name: "Личный состав" },
  { icon: "school", name: "Учебная часть" },
  { icon: "folder", name: "Документооборот" },
  { icon: "shield", name: "Управление" },
];

export default function Home() {
  const [requestedSection, setSection] = useState("Главная");
  const [guestKmbOpen, setGuestKmbOpen] = useState(false);
  const [trainingTarget,setTrainingTarget] = useState<KmbTarget|undefined>(undefined);
  const [member, setMember] = useState(false);
  const [role, setRole] = useState("");
  const allowed = (section: string) => publicSections.includes(section) || (!!role && (["Личный кабинет", "Уведомления"].includes(section) || (member && section === "Управление" && ["admin", "officer"].includes(role))));
  const active = allowed(requestedSection) ? requestedSection : "Главная";
  const [revision, setRevision] = useState(0);
  function setActive(section: string, target?: KmbTarget, shortcut?: "structure" | "create") {
    if (!allowed(section)) return;
    setManagementTarget(section === "Управление" && shortcut === "structure" ? "structure" : undefined);
    setPersonnelCreate(section === "Личный состав" && shortcut === "create");
    setGuestKmbOpen(false);
    setTrainingTarget(KMB_ENABLED && section === "Учебная часть" ? target : undefined);
    setSection(section);
    setRevision(n => n + 1);
  }
  const [profileOpen, setProfileOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [service, setService] = useState({rank:"", position:"", status:""});
  const [managementTarget, setManagementTarget] = useState<string | undefined>();
  const [personnelCreate, setPersonnelCreate] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState("");
  useEffect(() => {
    let alive = true;
    async function refresh() {
      const {data} = await supabase.auth.getUser();
      if (!data.user) return;
      const result = await supabase.storage.from("profile-avatars").createSignedUrl(`${data.user.id}/avatar`, 300);
      if (alive) setAvatarUrl(result.data?.signedUrl || "");
    }
    if (username) void refresh();
    const timer = setInterval(() => { if (username) void refresh(); }, 240000);
    return () => { alive = false; clearInterval(timer); };
  }, [username]);

const [loading, setLoading] = useState(true);

const [authError, setAuthError] = useState("");
const oauthFailureMessage = useRef("");
useEffect(() => {
  let disposed = false;
  let checking = false;
  let ending = false;
  let authVersion = 0;
  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const oauthFailed = query.has("portal_oauth_failed") || query.has("error") ||
    query.has("error_code") || fragment.has("error") || fragment.has("error_code");
  if (oauthFailed) {
    oauthFailureMessage.current = "Не удалось выполнить вход через Google. Доступ предоставляется администратором. Проверьте выбранную почту.";
    for (const key of ["portal_oauth_failed", "error", "error_code", "error_description"]) query.delete(key);
    window.history.replaceState(window.history.state, "", window.location.pathname + (query.toString() ? `?${query}` : ""));
  }
  let guestReason = oauthFailureMessage.current;
  let recheckRequested = false;
  let firstCheck = true;

  function showGuest(message = "") {
    if (disposed) return;
    setMember(false);
    setRole("");
    setUsername("");
    setDisplayName("");
    setService({rank:"", position:"", status:""});
    setAvatarUrl("");
    setProfileOpen(false);
    setSection(previous => publicSections.includes(previous) ? previous : "Главная");
    setTrainingTarget(undefined);
    setAuthError(message);
    setLoading(false);
  }

  async function endSession(message: string) {
    if (disposed || ending) return;
    ending = true;
    guestReason = message;
    showGuest(message);
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // Guest access remains available; no redirect on invalid sessions.
    }
  }

  async function checkUser() {
    if (disposed || checking || ending) return;
    checking = true;
    const version = authVersion;
    // Do not block guest access while the SDK waits for an auth/network lock.
    const deadline = firstCheck ? window.setTimeout(() => {
      if (!disposed && !ending && version === authVersion) {
        showGuest("Проверка учётной записи занимает больше времени. Публичный доступ открыт.");
      }
    }, 10000) : undefined;
    firstCheck = false;
    try {
      const { data: { session }, error: sessionError } =
        await supabase.auth.getSession();
      if (disposed || ending || version !== authVersion) return;
      if (sessionError) throw sessionError;
      if (!session) {
        showGuest(guestReason);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("username, full_name, role, is_blocked")
        .eq("id", session.user.id)
        .maybeSingle();
      if (disposed || ending || version !== authVersion) return;

      // PostgREST rejects blocked accounts before the query runs.
      if (profileError?.code === "42501" ||
          (!profileError && (!profile || profile.is_blocked))) {
        await endSession("Доступ к порталу ограничен.");
        return;
      }
      if (profileError) throw profileError;
      if (!profile || !["admin", "officer", "instructor"].includes(profile.role)) {
        await endSession("Доступ к личному кабинету предоставляется только администраторам, офицерам и инструкторам.");
        return;
      }

      const membership = await supabase.rpc("is_regiment_member");
      if (disposed || ending || version !== authVersion) return;
      if (membership.error || typeof membership.data !== "boolean") throw new Error("Membership check failed");
      if (!membership.data) {
        await endSession("Учётная запись не привязана к действующему личному составу. Обратитесь к администратору.");
        return;
      }
      const { data: personnel, error: personnelError } = await supabase
        .from("personnel")
        .select("full_name, rank_id, position_id, status")
        .eq("profile_id", session.user.id)
        .maybeSingle();
      if (disposed || ending || version !== authVersion) return;
      const [rankResult, positionResult] = await Promise.all([
        personnel?.rank_id != null ? supabase.from("ranks").select("name").eq("id", personnel.rank_id).maybeSingle() : Promise.resolve({data:null}),
        personnel?.position_id != null ? supabase.from("positions").select("name").eq("id", personnel.position_id).maybeSingle() : Promise.resolve({data:null}),
      ]);
      if (disposed || ending || version !== authVersion) return;
      setService({rank:rankResult.data?.name || "", position:positionResult.data?.name || "", status:personnel?.status || ""});
      setUsername(profile.username || "");
      setDisplayName((!personnelError && personnel?.full_name?.trim()) || profile.full_name?.trim() || "Новый пользователь");
      setMember(true);
      setGuestKmbOpen(false);
      setRole(profile.role);
      guestReason = "";
      oauthFailureMessage.current = "";
      setAuthError("");
      setLoading(false);
    } catch {
      if (!disposed && !ending && version === authVersion) {
        showGuest("Не удалось проверить учётную запись. Публичный доступ доступен; проверка повторится автоматически.");
      }
    } finally {
      window.clearTimeout(deadline);
      checking = false;
      if (recheckRequested && !disposed && !ending) {
        recheckRequested = false;
        window.setTimeout(() => { if (!disposed) void checkUser(); }, 0);
      }
    }
  }

  void checkUser();
  const interval = window.setInterval(() => void checkUser(), 30000);
  const onVisible = () => {
    if (document.visibilityState === "visible") void checkUser();
  };
  const onFocus = () => void checkUser();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onFocus);
  window.addEventListener("online", onFocus);

  const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      ending = true;
      authVersion++;
      showGuest(guestReason);
    } else if (event === "SIGNED_IN") {
      if (ending) {
        ending = false;
        authVersion++;
        guestReason = "";
        if (checking) recheckRequested = true;
      }
      if (!checking) window.setTimeout(() => { if (!disposed) void checkUser(); }, 0);
    }
  });

  return () => {
    disposed = true;
    window.clearInterval(interval);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("online", onFocus);
    subscription.unsubscribe();
  };
}, []);

async function logout() {
  const { error } = await supabase.auth.signOut();

  if (error) {
    alert("Не удалось выйти из системы.");
    return;
  }

  window.location.replace("/");
}

const roleNames: Record<string, string> = {
  admin: "Администратор",
  officer: "Офицер",
  instructor: "Инструктор",
  soldier: "Военнослужащий",
};

const authenticated = !loading && !!role && !authError;
const internal = authenticated && member;
const guest = !loading && !authenticated;

function openGuestKmb() {
  if (!KMB_ENABLED || !guest) return;
  setGuestKmbOpen(true);
  setRevision(n => n + 1);
  window.scrollTo(0, 0);
}


  return (
    <div className="portal">
      <NewYearTheme />
      <aside className="sidebar">
        <div className="brand">
          <div className="emblem">
  <img src="/emblem.png?v=2" alt="Эмблема полка" />
</div>
          <h2>101-й МСП</h2>
          <span>ВООРУЖЁННЫЕ СИЛЫ СССР</span>
        </div>

        <div className="nav-label">НАВИГАЦИЯ</div>

        <nav>
          {sections.filter(section => allowed(section.name)).map((section) => (
            <button
              key={section.name}
              className={active === section.name ? "nav active" : "nav"}
              onClick={() => setActive(section.name)}
            >
              <SnowCap />
              <span><PortalIcon name={section.icon}/></span>
              {section.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          MST · Афганская война
          <br />
          Информационный портал
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <span>101-й МСП / {active}</span>
          
<div style={{display:"flex",alignItems:"center",gap:12}}>
{authenticated ? <>
<NotificationBell onNavigate={setActive} />
<div className={styles.menuWrap}>
  <button type="button" className={styles.menuButton} aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)} onKeyDown={e => { if(e.key === "Escape") setProfileOpen(false); }}>
    <span className="user-avatar">{avatarUrl ? <img className={styles.avatarImage} src={avatarUrl} alt=""/> : displayName.charAt(0).toUpperCase()}</span>
    <span className="user-info"><strong>{displayName}</strong><span>{roleNames[role] || role}</span></span>
    <span aria-hidden="true">⌄</span>
  </button>
  {profileOpen && <div className={styles.menu}>
    <button onClick={() => {setActive("Личный кабинет"); setProfileOpen(false);}}>Личный кабинет</button>
    <button onClick={() => {setProfileOpen(false); void logout();}}>Выйти из системы</button>
  </div>}
</div>
</> : <Link className="primary-button" href="/login" prefetch={false}>Войти</Link>}

</div>
        </header>
        {authError && <p className="portal-auth-notice" role="status">{authError}</p>}

        <div className="portal-section portal-enter" key={`${active}:${revision}`}>
        {KMB_ENABLED && active === "Главная" && guest && guestKmbOpen ? (
          <div className="content">
            <button type="button" className="training-back" onClick={() => setActive("Главная")}>
              ← Вернуться на главную
            </button>
            <PublicKmbApplication />
          </div>
        ) : active === "Главная" && authenticated && !member ? (
          <div className="content">
            <section className="hero membership-wait" aria-labelledby="membership-title">
              <div className="membership-symbol" aria-hidden="true">◷</div>
              <div className="eyebrow">ИНФОРМАЦИОННАЯ СИСТЕМА ПОЛКА</div>
              <h1 id="membership-title">Ожидание привязки аккаунта</h1>
              <p>{displayName}, ваша учётная запись зарегистрирована. Для получения доступа к внутренним разделам обратитесь к администрации полка. Если ваша служба прекращена, доступ также ограничен.</p>
              <dl className="membership-details">
                <div><dt>Статус доступа</dt><dd>Ограничен</dd></div>
                <div><dt>Системная роль</dt><dd>{roleNames[role] || role}</dd></div>
              </dl>
              <button type="button" className="primary-button" onClick={() => window.location.reload()}>Обновить статус доступа</button>
              <p className="membership-note">Статус автоматически проверяется каждые 30 секунд.</p>
            </section>
          </div>
        ) : active === "Главная" ? (
          <div className="content">
            <div className={homeStyles.dashboard}>
              <section className={`${homeStyles.banner} ${internal ? homeStyles.staff : homeStyles.guest}`}>
                <div className={homeStyles.bannerCopy}>
                  <div className={homeStyles.kicker}>{internal ? "СЛУЖЕБНОЕ ПРОСТРАНСТВО" : "40-Я ОБЩЕВОЙСКОВАЯ АРМИЯ"}</div>
                  <h1>{internal ? "Электронный штаб" : "101-й мотострелковый полк"}</h1>
                  {internal ? <><p className={homeStyles.subtitle}>101-й мотострелковый полк</p><div className={homeStyles.identity}><h2>{service.rank ? `Здравия желаю, товарищ ${service.rank.toLocaleLowerCase("ru-RU")}!` : "Здравия желаю!"}</h2><strong>{displayName}</strong><p>{[service.rank, service.position].filter(Boolean).join(" · ") || roleNames[role]}</p>{service.status && <span className={service.status === "На службе" ? homeStyles.onDuty : homeStyles.otherStatus}>{service.status}</span>}</div></> : <><p className={homeStyles.subtitle}>Афганистан · 1987</p><p className={homeStyles.motto}>Верность долгу. Честь. Дисциплина.</p></>}
                </div>
                <div className={homeStyles.insignia}><img src="/emblem.png" alt="Эмблема 101-го МСП" /></div>
              </section>
              {KMB_ENABLED && guest && <section className={homeStyles.recruit}><PortalIcon name="school" size={36}/><h2>Заявки на прохождение КМБ</h2><p>Первый шаг на пути к службе в составе полка.</p><button type="button" className="primary-button" onClick={openGuestKmb}>Подать заявку на КМБ →</button></section>}
              <h2 className="section-title">{internal ? "Рабочее пространство" : "Быстрый доступ"}</h2>
              <div className={homeStyles.tiles}>
                {sections.slice(1).filter(section => allowed(section.name) && section.name !== "Управление").map(section => <button type="button" className={homeStyles.tile} key={section.name} onClick={() => setActive(section.name)}><PortalIcon name={section.icon} size={32}/><strong>{section.name}</strong><span>Открыть раздел →</span></button>)}
                {internal && allowed("Управление") && <button type="button" className={homeStyles.tile} onClick={() => setActive("Управление", undefined, "structure")}><PortalIcon name="network" size={32}/><strong>ОШС</strong><span>Структура полка →</span></button>}
              </div>
              {internal && (KMB_ENABLED || ["admin","officer"].includes(role)) && <><h2 className="section-title">Быстрые действия</h2><div className={homeStyles.actions}>
                {["admin","officer"].includes(role) && <button onClick={() => setActive("Личный состав", undefined, "create")}><PortalIcon name="users"/>Добавить военнослужащего<span>›</span></button>}
                {KMB_ENABLED && <><button onClick={() => setActive("Учебная часть", {tab:"applications"})}><PortalIcon name="file"/>Рассмотреть заявки на КМБ<span>›</span></button>
                <button onClick={() => setActive("Учебная часть", {tab:"sessions"})}><PortalIcon name="school"/>Проведение КМБ<span>›</span></button></>}
                {allowed("Управление") && <button onClick={() => setActive("Управление")}><PortalIcon name="shield"/>Управление порталом<span>›</span></button>}
              </div></>}
            </div>
          </div>
        ) : !internal && publicSections.includes(active) ? (
  <PublicSections key={active} section={active} role={authenticated ? role : ""} />
) : active === "Уведомления" && authenticated ? (
  <NotificationCenter onNavigate={setActive} />
) : active === "Личный кабинет" && authenticated ? (
  <UserProfile member={member} role={role} username={displayName} roleName={roleNames[role] || role} avatarUrl={avatarUrl} onAvatarChange={setAvatarUrl} />
) : active === "Личный состав" && internal ? (
  <Personnel key={role} role={role} initialCreate={personnelCreate} />
) : active === "Учебная часть" && internal ? (
  <Training key={role} role={role} initialTarget={trainingTarget} />
) : active === "Документооборот" && internal ? (
  <Documents key={role} role={role} />
) : active === "Управление" && internal && ["admin","officer"].includes(role) ? (
  <Management key={role} role={role} initialTarget={managementTarget} />
) : (

  <div className="content">
    <h1>{active}</h1>
    <div className="panel">
      <h3>Раздел в разработке</h3>
      <p>Функционал будет добавлен на следующих этапах.</p>
    </div>
  </div>
)}

        </div>
        <footer className="footer">
          © 101-й мотострелковый полк · Афганистан RP
        </footer>
      </main>
    </div>
  );
}
