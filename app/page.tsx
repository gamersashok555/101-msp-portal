
"use client";

import PortalIcon from "@/components/PortalIcon";

import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";
import { verifyPortalAccess } from "@/lib/portalAccess";
import NewYearTheme, { SnowCap } from "@/components/NewYearTheme";
import NotificationBell from "@/components/NotificationBell";
import Link from "next/link";

import type { KmbTarget } from "@/lib/kmb";
import { KMB_ENABLED } from "@/lib/features";
import styles from "./profile.module.css";
import { AWARDS_SECTION, HANDBOOK_SECTION } from "@/lib/referenceSections";
import { useReferenceNew } from "@/lib/useReferenceNew";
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

const AwardsCatalogue = dynamic(() => import("@/components/AwardsCatalogue"), { loading: SectionLoading });
const SoldierHandbook = dynamic(() => import("@/components/SoldierHandbook"), { loading: SectionLoading });

const publicSections: string[] = ["Главная", "Личный состав", "Учебная часть", "Документооборот", AWARDS_SECTION, HANDBOOK_SECTION];

const sections = [
  { icon: "home", name: "Главная" },
  { icon: "users", name: "Личный состав" },
  { icon: "school", name: "Учебная часть" },
  { icon: "folder", name: "Документооборот" },
  { icon: "medal", name: AWARDS_SECTION },
  { icon: "book", name: HANDBOOK_SECTION },
  { icon: "shield", name: "Управление" },
];

export default function Home() {
  const referenceNew = useReferenceNew();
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
  const [avatarUserId, setAvatarUserId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [service, setService] = useState({rank:"", position:"", status:""});
  const [managementTarget, setManagementTarget] = useState<string | undefined>();
  const [personnelCreate, setPersonnelCreate] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState("");
  useEffect(() => {
    if (!avatarUserId) return;
    let alive = true;
    async function refresh() {
      try {
        const result = await supabase.storage.from("profile-avatars").createSignedUrl(`${avatarUserId}/avatar`, 300);
        if (alive && !result.error) setAvatarUrl(result.data?.signedUrl || "");
      } catch {
        // Avatar availability never affects access to the portal.
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 240000);
    return () => { alive = false; clearInterval(timer); };
  }, [avatarUserId]);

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
  let verifiedUserId = "";
  let detailsVersion = 0;

  function showGuest(message = "", retrying = false) {
    if (disposed) return;
    verifiedUserId = "";
    detailsVersion++;
    setMember(false);
    setRole("");
    setAvatarUserId("");
    setDisplayName("");
    setService({rank:"", position:"", status:""});
    setAvatarUrl("");
    setProfileOpen(false);
    setSection(previous => publicSections.includes(previous) ? previous : "Главная");
    setTrainingTarget(undefined);
    setAuthError(message);
    setLoading(retrying);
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

  // Optional personnel details must not keep the authorized shell waiting.
  async function loadServiceDetails(userId: string, version: number, detailVersion: number) {
    const current = () => !disposed && !ending && version === authVersion &&
      detailVersion === detailsVersion && verifiedUserId === userId;
    try {
      const { data: personnel, error } = await supabase
        .from("personnel")
        .select("full_name, rank_id, position_id, status")
        .eq("profile_id", userId)
        .maybeSingle();
      if (!current() || error || !personnel) return;
      if (personnel.full_name?.trim()) setDisplayName(personnel.full_name.trim());
      const [rankResult, positionResult] = await Promise.all([
        personnel.rank_id != null ? supabase.from("ranks").select("name").eq("id", personnel.rank_id).maybeSingle() : Promise.resolve({data:null}),
        personnel.position_id != null ? supabase.from("positions").select("name").eq("id", personnel.position_id).maybeSingle() : Promise.resolve({data:null}),
      ]);
      if (!current()) return;
      setService({rank:rankResult.data?.name || "", position:positionResult.data?.name || "", status:personnel.status || ""});
    } catch {
      // A failure here is not an authorization failure.
    }
  }

  async function checkUser() {
    if (disposed || checking || ending) return;
    checking = true;
    const version = authVersion;
    // Inform users about a slow check without pretending they have signed out.
    const deadline = firstCheck ? window.setTimeout(() => {
      if (!disposed && !ending && version === authVersion) {
        setAuthError("Проверка учётной записи занимает больше времени. Публичные разделы доступны.");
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
      if (verifiedUserId && verifiedUserId !== session.user.id) {
        showGuest("", true);
      }

      const accessController = new AbortController();
      const accessDeadline = window.setTimeout(() => accessController.abort(), 12000);
      let access;
      try {
        access = await verifyPortalAccess(
          () => supabase.from("profiles")
            .select("full_name, role, is_blocked")
            .eq("id", session.user.id)
            .abortSignal(accessController.signal)
            .maybeSingle(),
          () => supabase.rpc("is_regiment_member").abortSignal(accessController.signal),
        );
      } finally {
        window.clearTimeout(accessDeadline);
      }
      if (disposed || ending || version !== authVersion) return;
      if (access.kind === "denied") {
        await endSession(access.message);
        return;
      }

      const profile = access.profile;
      const userChanged = verifiedUserId !== session.user.id;
      verifiedUserId = session.user.id;
      if (userChanged) {
        setService({rank:"", position:"", status:""});
        setAvatarUrl("");
        setDisplayName(profile.full_name?.trim() || "Новый пользователь");
      }
      setAvatarUserId(session.user.id);
      setMember(true);
      setGuestKmbOpen(false);
      setRole(profile.role);
      guestReason = "";
      oauthFailureMessage.current = "";
      setAuthError("");
      setLoading(false);
      void loadServiceDetails(session.user.id, version, ++detailsVersion);
    } catch {
      if (!disposed && !ending && version === authVersion) {
        showGuest("Не удалось проверить учётную запись. Публичные разделы доступны; проверка повторится автоматически.", true);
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

  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      ending = true;
      authVersion++;
      showGuest(guestReason);
    } else if (event === "SIGNED_IN") {
      if (ending || (verifiedUserId && session?.user.id !== verifiedUserId)) {
        if (!ending) showGuest("", true);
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
              <span className="portal-nav-name">{section.name}</span>
              {referenceNew && [AWARDS_SECTION, HANDBOOK_SECTION].includes(section.name) && <span className="portal-nav-new">Новое</span>}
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
</> : loading ? <span role="status" aria-live="polite">Проверяем доступ…</span> : <Link className="primary-button" href="/login" prefetch={false}>Войти</Link>}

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
                  <div className={homeStyles.kicker}>{internal ? "СЛУЖЕБНОЕ ПРОСТРАНСТВО" : loading ? "ПРОВЕРКА ДОСТУПА" : "40-Я ОБЩЕВОЙСКОВАЯ АРМИЯ"}</div>
                  <h1>{internal ? "Электронный штаб" : "101-й мотострелковый полк"}</h1>
                  {internal ? <><p className={homeStyles.subtitle}>101-й мотострелковый полк</p><div className={homeStyles.identity}><h2>{service.rank ? `Здравия желаю, товарищ ${service.rank.toLocaleLowerCase("ru-RU")}!` : "Здравия желаю!"}</h2><strong>{displayName}</strong><p>{[service.rank, service.position].filter(Boolean).join(" · ") || roleNames[role]}</p>{service.status && <span className={service.status === "На службе" ? homeStyles.onDuty : homeStyles.otherStatus}>{service.status}</span>}</div></> : <><p className={homeStyles.subtitle}>Афганистан · 1987</p><p className={homeStyles.motto} role={loading ? "status" : undefined}>{loading ? "Восстанавливаем доступ к порталу…" : "Верность долгу. Честь. Дисциплина."}</p></>}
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
        ) : active === AWARDS_SECTION ? (
  <AwardsCatalogue key={internal ? role : "guest"} role={internal ? role : ""} />
) : active === HANDBOOK_SECTION ? (
  <SoldierHandbook key={internal ? role : "guest"} role={internal ? role : ""} />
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
