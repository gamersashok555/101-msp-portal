
"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import styles from "./login.module.css";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleGoogleLogin() {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin + "/oauth-return.html",
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (error) {
        setError(
          "Не удалось выполнить авторизацию. Обратитесь к администратору."
        );
        setLoading(false);
      }
    } catch {
      setError("Ошибка подключения к серверу.");
      setLoading(false);
    }
  }

  return (
    <main className={styles.screen}>
      <header className={styles.brand}>
        <img
          src="/images/emblem.png"
          alt="Государственный герб СССР"
          width={94}
          height={94}
        />

        <p className={styles.eyebrow}>
          МИНИСТЕРСТВО ОБОРОНЫ СССР
        </p>

        <h1>
          101-й гвардейский
          <br />
          мотострелковый полк
        </h1>

        <p className={styles.subtitle}>
          Единая информационная система
        </p>
      </header>

      <section
        className={styles.panel}
        aria-labelledby="login-title"
      >
        <h2 id="login-title">
          Вход в систему
        </h2>

        <p className={styles.hint}>
          Используйте Google-аккаунт, указанный администратором.
        </p>

        <div className={styles.form}>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className={styles.submit}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              background: "#ffffff",
              color: "#202124",
              minHeight: "48px",
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 48 48"
              aria-hidden="true"
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6C44.4 38.04 46.98 31.9 46.98 24.55z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59a14.41 14.41 0 010-9.18l-7.98-6.19a24 24 0 000 21.56l7.98-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6C30.02 37.65 27.25 38.5 24 38.5c-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>

            {loading
              ? "Переход к Google..."
              : "Войти через Google"}
          </button>
        </div>

        <p className={styles.notice}>
          Вход доступен предварительно зарегистрированным инструкторам, офицерам и администрации портала.
        </p>

        <p className={styles.help}>
          Если у вас нет доступа, обратитесь к администратору.
        </p>

        <p className={styles.help}>
          <Link className={styles.link} href="/">
            Вернуться на главную
          </Link>
        </p>
      </section>

      <footer className={styles.footer}>
        101-й МСП · MST · Афганистан RP
      </footer>
    </main>
  );
}
