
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
    if (username) void refresh().catch(() => console.warn("[portal-auth] avatar lookup failed"));
    const timer = setInterval(() => { if (username) void refresh().catch(() => console.warn("[portal-auth] avatar lookup failed")); }, 240000);
    return () => { alive = false; clearInterval(timer); };
  }, [username]);

const router = useRouter();

const [loading, setLoading] = useState(true);
const retryAuth = useRef<() => void>(() => {});

const [authError, setAuthError] = useState("");
const [accessDenied, setAccessDenied] = useState(false);
const [oauthFailure, setOauthFailure] = useState(false);
const denialButton = useRef<HTMLButtonElement>(null);
useEffect(() => {
  if (accessDenied) denialButton.current?.focus();
}, [accessDenied]);


useEffect(() => {
  let disposed = false;
  let checking = false;
  let ending = false;
  let generation = 0;
  let controller: AbortController | undefined;
  let currentUser = "";
  let nameRequest: AbortController | undefined;
  function invalidate() {
    generation++; controller?.abort(); nameRequest?.abort(); checking = false; currentUser = "";
  }

  async function endSession() {
    if (disposed || ending) return;
    ending = true;
    invalidate();
    setMember(false);
    setRole("");
    setUsername("");
    setDisplayName("");
    setAuthError("");
    setOauthFailure(false);
    setAccessDenied(true);
    setLoading(false);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error && !disposed) setAuthError("Не удалось завершить сессию. Обновите страницу.");
    } finally {
      if (!disposed) { ending = false; setSection("Главная"); }
    }
  }

  async function checkUser() {
    if (disposed || checking || ending) return;
    checking = true;
    const run = ++generation;
    const abort = new AbortController();
    controller = abort;
    const deadline = performance.now() + 15000;
    let stage = "session";
    const valid = () => !disposed && !ending && run === generation;
    async function bounded<T>(label: string, task: PromiseLike<T>): Promise<T> {
      stage = label;
      const started = performance.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([Promise.resolve(task), new Promise<never>((_, reject) => {
          timer = setTimeout(() => { reject(new Error("Timeout: " + label)); abort.abort(); }, Math.max(0, deadline - performance.now()));
        })]);
      } finally {
        clearTimeout(timer);
        console.debug("[portal-auth]", label, Math.round(performance.now() - started), "ms");
      }
    }
    try {
      const { data: { session }, error: sessionError } =
        await bounded("session", supabase.auth.getSession());
      if (!valid()) return;
      if (sessionError) throw sessionError;
      if (!session) {
        setMember(false); setRole(""); setUsername(""); setDisplayName(""); setAvatarUrl(""); setLoading(false);
        return;
      }

      const { data: profile, error: profileError } = await bounded("profile", supabase
        .from("profiles")
        .select("username, full_name, role, is_blocked")
        .eq("id", session.user.id)
        .abortSignal(abort.signal).maybeSingle());
      if (!valid()) return;

      // PostgREST rejects blocked accounts before the query runs.
      if (profileError?.code === "42501" ||
          (!profileError && (!profile || profile.is_blocked))) {
        await endSession();
        return;
      }
      if (profileError) throw profileError;
      if (!profile || !["admin", "officer", "instructor"].includes(profile.role)) {
        await endSession();
        return;
      }

      const membership = await bounded("membership", supabase.rpc("is_regiment_member").abortSignal(abort.signal));
      if (!valid()) return;
      if (membership.error || typeof membership.data !== "boolean") throw new Error("Membership check failed");
      const permitted = membership.data === true;
      if (!permitted) {
        await endSession();
        return;
      }
      currentUser = session.user.id;
      setUsername(profile.username || "");
      setDisplayName(profile.full_name?.trim() || "Новый пользователь");
      setMember(permitted);
      if (!permitted) setSection(previous => ["Главная", "Уведомления"].includes(previous) ? previous : "Главная");
      setRole(permitted ? profile.role : "");
      setAccessDenied(false);
      setOauthFailure(false);
      setAuthError("");
      setLoading(false);
      nameRequest?.abort();
      const nameAbort = new AbortController();
      nameRequest = nameAbort;
      const nameTimer = setTimeout(() => nameAbort.abort(), 10000);
      void (async () => {
        try {
          const { data, error } = await supabase.from("personnel").select("full_name")
            .eq("profile_id", session.user.id).abortSignal(nameAbort.signal).maybeSingle();
          if (valid() && currentUser === session.user.id && !nameAbort.signal.aborted && !error && data?.full_name?.trim()) setDisplayName(data.full_name.trim());
        } catch { console.warn("[portal-auth] optional personnel lookup failed"); }
        finally { clearTimeout(nameTimer); }
      })();
    } catch (error) {
      if (valid()) {
        console.warn("[portal-auth] failed stage:", stage, error instanceof Error ? error.name : "request error");
        currentUser = "";
        nameRequest?.abort();
        setRole(""); setUsername(""); setDisplayName(""); setAvatarUrl("");
        setMember(false);
        setSection("Главная");
        setAuthError("Не удалось проверить полномочия. Повторная проверка выполняется автоматически.");
        setLoading(false);
      }
    } finally {
      if (run === generation) checking = false;
    }
  }

  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const oauthError = query.get("portal_oauth_failed") || query.get("error") || fragment.get("error") || query.get("error_code") || fragment.get("error_code");
  if (oauthError) {
    setOauthFailure(true);
    setAccessDenied(true);
    setLoading(false);
    for (const key of ["portal_oauth_failed", "error", "error_code", "error_description"]) query.delete(key);
    window.history.replaceState(window.history.state, "", window.location.pathname + (query.toString() ? `?${query}` : ""));
  }
  retryAuth.current = () => void checkUser();
  void checkUser();
  const interval = window.setInterval(() => void checkUser(), 30000);
  const onVisible = () => {
    if (document.visibilityState === "visible") void checkUser();
  };
  const onFocus = () => void checkUser();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onFocus);

  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      invalidate();
      ending = false;
      setMember(false);
    setRole("");
      setUsername("");
    setDisplayName("");
      setAuthError("");
      setAvatarUrl("");
      setLoading(false);
      setSection("Главная");
    } else if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
      if (currentUser && session?.user.id !== currentUser) {
        invalidate(); setMember(false); setRole(""); setUsername(""); setDisplayName(""); setAvatarUrl("");
      }
      window.setTimeout(() => void checkUser(), 0);
    }
  });

  return () => {
    disposed = true;
    invalidate();
    retryAuth.current = () => {};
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

        {authError && <div className="portal-auth-notice" role="status">{authError} <button type="button" className="primary-button" onClick={() => retryAuth.current()}>Повторить проверку</button></div>}
        {accessDenied && (
          <div className="access-denied-overlay" onKeyDown={e => {
            if (e.key === "Escape") setAccessDenied(false);
            if (e.key === "Tab") { e.preventDefault(); denialButton.current?.focus(); }
          }}>
            <section className="access-denied-modal" role="alertdialog" aria-modal="true" aria-labelledby="access-denied-title" aria-describedby="access-denied-description">
              <div className="access-denied-icon" aria-hidden="true">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="M12 8v5m0 4h.01"/></svg>
              </div>
              <div className="access-denied-eyebrow">СИСТЕМА КОНТРОЛЯ ДОСТУПА</div>
              <h2 id="access-denied-title">{oauthFailure ? "Авторизация не выполнена" : "Доступ ограничен"}</h2>
              <p id="access-denied-description">{oauthFailure ? "Не удалось завершить вход через Google. Возможно, вашей учётной записи не предоставлен доступ либо произошла ошибка авторизации." : "Ваша учётная запись не имеет необходимых полномочий для доступа к закрытой части информационного портала."}</p>
              <p className="access-denied-help">Авторизация доступна исключительно уполномоченным лицам. Для получения доступа обратитесь к командованию или администрации портала.</p>
              <button ref={denialButton} type="button" className="primary-button" onClick={() => { setAccessDenied(false); setSection("Главная"); }}>Вернуться на главную</button>
              <small>101-й гвардейский мотострелковый полк</small>
            </section>
          </div>
        )}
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
