
"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";
import NewYearTheme, { SnowCap } from "@/components/NewYearTheme";
import NotificationBell from "@/components/NotificationBell";
import styles from "./profile.module.css";

function SectionLoading() {
  return <p role="status" aria-live="polite">Загрузка раздела…</p>;
}

const Personnel = dynamic(() => import("@/components/Personnel"), { loading: SectionLoading });
const Training = dynamic(() => import("@/components/Training"), { loading: SectionLoading });
const Documents = dynamic(() => import("@/components/Documents"), { loading: SectionLoading });
const Management = dynamic(() => import("@/components/Management"), { loading: SectionLoading });
const NotificationCenter = dynamic(() => import("@/components/NotificationCenter"), { loading: SectionLoading });

const sections = [
  { icon: "⌂", name: "Главная" },
  { icon: "♟", name: "Личный состав" },
  { icon: "★", name: "Учебная часть" },
  { icon: "▤", name: "Документооборот" },
  { icon: "⚙", name: "Управление" },
];


export default function Home() {
  const [requestedSection, setSection] = useState("Главная");
  const [member, setMember] = useState(false);
  const [role, setRole] = useState("");
  const allowed = (section: string) => ["Главная", "Личный состав", "Учебная часть", "Документооборот"].includes(section) || (member && (section === "Уведомления" || (section === "Управление" && ["admin", "officer"].includes(role))));
  const active = allowed(requestedSection) ? requestedSection : "Главная";
  const [revision, setRevision] = useState(0);
  const edited = useRef(false);
  function setActive(section: string) {
    if (!allowed(section)) return;
    if (edited.current && !window.confirm("В разделе изменялись поля. Несохранённые данные могут быть потеряны. Продолжить?")) return;
    edited.current = false;
    setSection(section);
    setRevision(n => n + 1);
  }
  const [profileOpen, setProfileOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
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

const router = useRouter();

const [loading, setLoading] = useState(true);

const [authError, setAuthError] = useState("");


useEffect(() => {
  let disposed = false;
  let checking = false;
  let ending = false;

  async function endSession(message: string) {
    if (disposed || ending) return;
    ending = true;
    setMember(false);
    setRole("");
    setUsername("");
    setDisplayName("");
    setAuthError(message);
    setLoading(false);
    try {
      await supabase.auth.signOut({ scope: "local" });
    } finally {
      if (!disposed) setSection("Главная");
    }
  }

  async function checkUser() {
    if (disposed || checking || ending) return;
    checking = true;
    try {
      const { data: { session }, error: sessionError } =
        await supabase.auth.getSession();
      if (disposed) return;
      if (sessionError) throw sessionError;
      if (!session) {
        setMember(false); setRole(""); setUsername(""); setDisplayName(""); setAvatarUrl(""); setAuthError(""); setLoading(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("username, full_name, role, is_blocked")
        .eq("id", session.user.id)
        .maybeSingle();
      if (disposed || ending) return;

      // PostgREST rejects blocked accounts before the query runs.
      if (profileError?.code === "42501" ||
          (!profileError && (!profile || profile.is_blocked))) {
        await endSession("Доступ к порталу ограничен.");
        return;
      }
      if (profileError) throw profileError;
      if (!profile || !["admin", "officer", "instructor"].includes(profile.role)) {
        await endSession("Недействительные полномочия аккаунта.");
        return;
      }

      const membership = await supabase.rpc("is_regiment_member");
      if (disposed || ending) return;
      if (membership.error || typeof membership.data !== "boolean") throw new Error("Membership check failed");
      const permitted = membership.data === true;
      const { data: personnel, error: personnelError } = permitted ? await supabase
        .from("personnel")
        .select("full_name")
        .eq("profile_id", session.user.id)
        .maybeSingle() : { data: null, error: null };
      if (disposed || ending) return;
      setUsername(profile.username || "");
      setDisplayName((!personnelError && personnel?.full_name?.trim()) || profile.full_name?.trim() || "Новый пользователь");
      setMember(permitted);
      if (!permitted) setSection(previous => ["Главная", "Уведомления"].includes(previous) ? previous : "Главная");
      setRole(permitted ? profile.role : "");
      setAuthError("");
      setLoading(false);
    } catch {
      if (!disposed && !ending) {
        setMember(false);
        setSection("Главная");
        setAuthError("Не удалось проверить полномочия. Повторная проверка выполняется автоматически.");
        setLoading(false);
      }
    } finally {
      checking = false;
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

  const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      ending = false;
      setMember(false);
    setRole("");
      setUsername("");
    setDisplayName("");
      setAuthError("");
      setAvatarUrl("");
      setLoading(false);
      setSection("Главная");
    }
  });

  return () => {
    disposed = true;
    window.clearInterval(interval);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", onFocus);
    subscription.unsubscribe();
  };
}, [router]);




async function logout() {
  const { error } = await supabase.auth.signOut();

  if (error) {
    alert("Не удалось выйти из системы.");
    return;
  }

  setSection("Главная");
}

const roleNames: Record<string, string> = {
  admin: "Администратор",
  officer: "Офицер",
  instructor: "Инструктор",
  soldier: "Военнослужащий",
};

if (loading) {
  return (
    <div className="loading-screen portal-auth-loading">
      <img src="/images/emblem.png" alt="Герб СССР" />
      <h2>101-й гвардейский МСП</h2>
      <div className="portal-progress" aria-hidden="true" />
      <p role="status">Загрузка профиля и проверка полномочий…</p>
    </div>
  );
}



  return (
    <div className="portal">
      <NewYearTheme />
      <aside className="sidebar">
        <div className="brand">
          <div className="emblem">
  <img src="/emblem.png" alt="Эмблема полка" />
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
              <span>{section.icon}</span>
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
{member && <NotificationBell onNavigate={setActive} />}
{member ? (
<div className={styles.menuWrap}>
  <button type="button" className={styles.menuButton} aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)} onKeyDown={e => { if(e.key === "Escape") setProfileOpen(false); }}>
    <span className="user-avatar">{avatarUrl ? <img className={styles.avatarImage} src={avatarUrl} alt=""/> : displayName.charAt(0).toUpperCase()}</span>
    <span className="user-info"><strong>{displayName}</strong><span>{roleNames[role] || role}</span></span>
    <span aria-hidden="true">⌄</span>
  </button>
  {profileOpen && <div className={styles.menu}>
    <button onClick={() => {setProfileOpen(false); void logout();}}>Выйти из системы</button>
  </div>}
</div>
) : <button className="primary-button" onClick={() => router.push("/login")}>Войти</button>}
</div>
        </header>

        {authError && <p role="status">{authError}</p>}
        <div className="portal-section portal-enter" key={`${active}:${revision}`} onChangeCapture={e => {
          const el = e.target;
          if (el instanceof HTMLInputElement && !["search", "button", "submit", "reset"].includes(el.type) || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) edited.current = true;
        }}>
        {active === "Главная" ? (
          <div className="content">
            <section className="hero">
              <div className="eyebrow">
                ИНФОРМАЦИОННАЯ СИСТЕМА ПОЛКА
              </div>

              <h1>101-й мотострелковый полк</h1>

              <p>
                Единый портал управления личным составом,
                учебной подготовкой и служебной документацией.
              </p>

              <button
                className="primary-button"
                onClick={() => setActive("Учебная часть")}
              >
                Перейти в учебную часть →
              </button>
            </section>

            <h2 className="section-title">Быстрый доступ</h2>

            <div className="modules">
              {sections.slice(1).filter(section => allowed(section.name)).map((section) => (
                <button
                  className="panel module"
                  key={section.name}
                  onClick={() => setActive(section.name)}
                >
                  <span className="module-icon">
                    {section.icon}
                  </span>
                  <h3>{section.name}</h3>
                  <p>Открыть раздел →</p>
                </button>
              ))}
            </div>
          </div>
        ) : active === "Уведомления" ? (
  <NotificationCenter onNavigate={setActive} />
) : active === "Личный состав" ? (
  <Personnel key={role} role={role} />
) : active === "Учебная часть" ? (
  <Training key={role} role={role} />
) : active === "Документооборот" ? (
  <Documents key={role} role={role} />
) : active === "Управление" ? (
  <Management key={role} role={role} />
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
