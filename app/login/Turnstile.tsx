"use client";
import { useEffect, useRef, useState } from "react";
import Script from "next/script";

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
function api() { return (window as Window & { turnstile?: TurnstileApi }).turnstile; }
export default function Turnstile({ onToken, attempt, action, siteKey }: { onToken: (token: string) => void; attempt: number; action?: string; siteKey?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [detail, setDetail] = useState("");
  const [retry, setRetry] = useState(0);
  const key = siteKey || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  useEffect(() => {
    onToken("");
    const client = api();
    if (!ready || !key || !host.current || !client) return;
    setFailed(false);
    setDetail("");
    let active = true;
    let id: string;
    try {
      id = client.render(host.current, {
        sitekey: key, theme: "dark", size: "normal", ...(action ? { action } : {}),
        callback: (token: string) => { if (active) { setFailed(false); onToken(token); } },
        "expired-callback": () => { if (active) onToken(""); },
        "timeout-callback": () => { if (active) { onToken(""); setFailed(true); } },
        "error-callback": (code: string) => { if (active) { onToken(""); setDetail(String(code)); setFailed(true); console.error("Turnstile:", code); } },
      });
    } catch (error) { setDetail(error instanceof Error ? error.message : String(error)); console.error("Turnstile render:", error); setFailed(true); return; }
    return () => { active = false; client.remove(id); };
  }, [ready, key, attempt, retry, onToken, action]);
  if (!key) return <p role="alert">Не настроен ключ проверки безопасности. Обратитесь к администратору.</p>;
  return <div style={{ minWidth: 0 }}>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setReady(true)} onError={() => setFailed(true)} />
    <div ref={host} />
    {!ready && !failed && <p role="status">Загрузка проверки безопасности…</p>}
    {failed && <div role="alert">Не удалось выполнить проверку. {detail && <span>Ошибка: {detail}. </span>}{ready ? <button type="button" onClick={() => setRetry(n => n + 1)}>Повторить проверку</button> : <button type="button" onClick={() => window.location.reload()}>Обновить страницу</button>}</div>}
  </div>;
}
