"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import styles from "./login.module.css";

import Turnstile from "./Turnstile";

export default function LoginPage() {
  const router = useRouter();
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading || redirecting) return;
    setError("");
    if (!captchaToken) { setError("Пройдите проверку безопасности."); return; }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken } });
      if (error) {
        setError(error.status === 429 ? "Слишком много попыток. Повторите вход позже." : "Не удалось войти. Проверьте данные или обратитесь к администратору.");
        return;
      }
      setRedirecting(true); router.replace("/");
      router.refresh();
    } catch {
      setError("Не удалось подключиться к серверу. Повторите попытку.");
    } finally {
      setCaptchaToken("");
      setCaptchaAttempt(n => n + 1);
      setLoading(false);
    }
  }

  return (
    <main className={styles.screen}>
    {(loading || redirecting) && <div className="portal-auth-overlay" role="status" aria-live="polite">
      <img src="/images/emblem.png" alt="" />
      <h2>101-й гвардейский МСП</h2>
      <p>{redirecting ? "Открытие портала…" : "Проверка учётных данных…"}</p>
      <div className="portal-progress" aria-hidden="true" />
    </div>}
      <header className={styles.brand}>
        <img src="/images/emblem.png" alt="Государственный герб СССР" width={94} height={94} />
        <p className={styles.eyebrow}>МИНИСТЕРСТВО ОБОРОНЫ СССР</p>
        <h1>101-й гвардейский<br />мотострелковый полк</h1>
        <p className={styles.subtitle}>Единая информационная система</p>
      </header>
      <section className={styles.panel} aria-labelledby="login-title">
        <h2 id="login-title">Авторизация</h2>
        <p className={styles.hint}>Войдите в свою учётную запись</p>
        <form onSubmit={handleLogin} className={styles.form}>
          <label htmlFor="email">Электронная почта</label>
          <input id="email" name="email" type="email" autoComplete="username" placeholder="Введите электронную почту" value={email} onChange={e => setEmail(e.target.value)} required disabled={loading || redirecting} />
          <label htmlFor="password">Пароль</label>
          <div className={styles.password}>
            <input id="password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" placeholder="Введите пароль" value={password} onChange={e => setPassword(e.target.value)} required disabled={loading || redirecting} />
            <button type="button" className={styles.toggle} onClick={() => setVisible(v => !v)} aria-label={visible ? "Скрыть пароль" : "Показать пароль"} aria-pressed={visible}>{visible ? "Скрыть" : "Показать"}</button>
          </div>
          <Turnstile onToken={setCaptchaToken} attempt={captchaAttempt} />
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button type="submit" className={styles.submit} disabled={loading || redirecting || !captchaToken}>{loading ? "Выполняется вход…" : "Войти в систему"}</button>
        </form>
        <p className={styles.notice}>Нет учётной записи? <Link className={styles.link} href="/register">Зарегистрироваться</Link></p>
        <p className={styles.help}>Проблемы со входом? Обратитесь к администратору.</p>
      </section>
      <footer className={styles.footer}>101-й МСП · MST · Афганистан RP</footer>
    </main>
  );
}
