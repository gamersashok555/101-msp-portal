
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
  const [verifiedUserId, setVerifiedUserId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  useEffect(() => {
    if (!verifiedUserId) return;
    let alive = true;
    let pending = false;
    async function refresh() {
      if (!alive || pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        const { data, error } = await supabase.storage.from("profile-avatars")
          .createSignedUrl(`${verifiedUserId}/avatar`, 300);
        if (alive && !error && data?.signedUrl) setAvatarUrl(data.signedUrl);
      } catch {
        // An optional avatar must not interrupt the portal.
      } finally { pending = false; }
    }
    let lastAttempt = 0;
    function refreshIfDue() {
      if (document.visibilityState === "hidden" || pending || Date.now() - lastAttempt < 240000) return;
      lastAttempt = Date.now();
      void refresh();
    }
    refreshIfDue();
    const timer = window.setInterval(refreshIfDue, 15000);
    document.addEventListener("visibilitychange", refreshIfDue);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfDue);
    };
  }, [verifiedUserId]);

const router = useRouter();

const [loading, setLoading] = useState(true);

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
  let lastCheck = 0;
  let verified = false;
  let verifiedId = "";
  let controller: AbortController | null = null;
  let retry: number | undefined;
  let eventTimer: number | undefined;
  let failures = 0;

  function bounded<T>(promise: PromiseLike<T>, ms = 10000): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("Auth request timed out")), ms);
      Promise.resolve(promise).then(
        value => { window.clearTimeout(timer); resolve(value); },
        error => { window.clearTimeout(timer); reject(error); }
      );
    });
  }

  function clearIdentity() {
    verified = false;
    verifiedId = "";
    setMember(false); setRole(""); setVerifiedUserId("");
    setDisplayName(""); setAvatarUrl(""); setProfileOpen(false);
  }

  async function endSession() {
    if (disposed || ending) return;
    ending = true;
    clearIdentity();
    setAuthError("");
    setOauthFailure(false);
    setAccessDenied(true);
    setLoading(false);
    try {
      const { error } = await bounded(supabase.auth.signOut({ scope: "local" }));
      if (error && !disposed) setAuthError("Не удалось завершить сессию. Обновите страницу.");
    } catch {
      if (!disposed) setAuthError("Не удалось завершить сессию. Обновите страницу.");
    } finally {
      if (!disposed) { ending = false; setSection("Главная"); }
    }
  }

  async function checkUser(force = false) {
    if (disposed || checking || ending) return;
    if (!force && Date.now() - lastCheck < 10000) return;
    window.clearTimeout(retry);
    checking = true;
    lastCheck = Date.now();
    const run = generation;
    const request = new AbortController();
    controller = request;
    const current = () => !disposed && generation === run && !ending;
    const deadline = window.setTimeout(() => request.abort(), 12000);
    try {
      const { data: { session }, error: sessionError } =
        await bounded(supabase.auth.getSession());
      if (!current()) return;
      if (sessionError) throw sessionError;
      if (!session) {
        clearIdentity(); setAuthError(""); setLoading(false);
        failures = 0;
        return;
      }
      if (verifiedId && verifiedId !== session.user.id) {
        clearIdentity(); setSection("Главная");
      }
      const [profileResult, membership] = await bounded(Promise.all([
        supabase.from("profiles").select("username, full_name, role, is_blocked")
          .eq("id", session.user.id).abortSignal(request.signal).maybeSingle(),
        supabase.rpc("is_regiment_member").abortSignal(request.signal)
      ]), 12000);
      if (!current()) return;
      const { data: profile, error: profileError } = profileResult;
      if (profileError?.code === "42501" ||
          (!profileError && (!profile || profile.is_blocked || !["admin", "officer", "instructor"].includes(profile.role)))) {
        await endSession(); return;
      }
      if (profileError) throw profileError;
      if (membership.error || typeof membership.data !== "boolean") throw new Error("Membership check failed");
      if (!membership.data || !profile) { await endSession(); return; }
      const firstVerification = !verified;
      verified = true;
      verifiedId = session.user.id;
      failures = 0;
      setVerifiedUserId(session.user.id);
      if (firstVerification) setDisplayName(profile.full_name?.trim() || "Новый пользователь");
      setMember(true); setRole(profile.role);
      setAccessDenied(false); setOauthFailure(false); setAuthError(""); setLoading(false);
      // Optional display name must not delay access verification.
      if (firstVerification) {
        const nameRequest = new AbortController();
        const nameTimer = window.setTimeout(() => nameRequest.abort(), 8000);
        void Promise.resolve(supabase.from("personnel").select("full_name")
          .eq("profile_id", session.user.id).abortSignal(nameRequest.signal).maybeSingle())
          .then(({data, error}) => {
            if (current() && verifiedId === session.user.id && !error && data?.full_name?.trim()) setDisplayName(data.full_name.trim());
          }).catch(() => {}).finally(() => window.clearTimeout(nameTimer));
      }
    } catch (error) {
      if (current()) {
        console.warn("Portal authorization check failed", error instanceof Error ? error.name : "request error");
        // Fail closed on an unverified connection; retain requested section for recovery.
        clearIdentity();
        setAuthError("Не удалось проверить полномочия. Повторная проверка выполняется автоматически.");
        setLoading(false);
        failures++;
        retry = window.setTimeout(() => void checkUser(true), Math.min(30000, 3000 * 2 ** Math.min(failures - 1, 4)));
      }
    } finally {
      window.clearTimeout(deadline);
      request.abort();
      if (controller === request) controller = null;
      checking = false;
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
  void checkUser();
  const interval = window.setInterval(() => {
    if (document.visibilityState === "visible") void checkUser();
  }, 30000);
  const onVisible = () => {
    if (document.visibilityState === "visible") void checkUser();
  };
  const onFocus = () => void checkUser();
  const onOnline = () => void checkUser(true);
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onFocus);

  const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      generation++;
      controller?.abort();
      window.clearTimeout(retry);
      window.clearTimeout(eventTimer);
      clearIdentity();
      ending = false;
      setAuthError("");
      setAvatarUrl("");
      setLoading(false);
      setSection("Главная");
    } else if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
      window.clearTimeout(eventTimer);
      eventTimer = window.setTimeout(() => void checkUser(!verified), 0);
    }
  });

  return () => {
    disposed = true;
    controller?.abort();
    window.clearTimeout(retry);
    window.clearTimeout(eventTimer);
    window.removeEventListener("online", onOnline);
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

        {authError && <p className="portal-auth-notice" role="status">{authError}</p>}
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
