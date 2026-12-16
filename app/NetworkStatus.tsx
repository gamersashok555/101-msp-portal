"use client";

import { useEffect, useState } from "react";
import styles from "./network-status.module.css";

export default function NetworkStatus() {
  const [status, setStatus] = useState<"offline" | "online" | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wasOffline = !navigator.onLine;
    const offline = () => {
      clearTimeout(timer);
      wasOffline = true;
      setStatus("offline");
    };
    const online = () => {
      if (!wasOffline) return;
      wasOffline = false;
      clearTimeout(timer);
      setStatus("online");
      timer = setTimeout(() => setStatus(null), 5000);
    };
    if (wasOffline) offline();
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);
  return (
    <div className={styles.region} role="status" aria-live="polite" aria-atomic="true">
      {status && <div className={`${styles.notice} ${status === "offline" ? styles.offline : styles.online}`}>
        <strong>{status === "offline" ? "Соединение потеряно" : "Сетевое подключение восстановлено"}</strong>
        <span>{status === "offline" ? "Проверьте подключение к интернету. Не закрывайте страницу, если есть несохранённые данные." : "Можно повторить неудавшиеся запросы, предварительно проверив результат операции."}</span>
      </div>}
    </div>
  );
}
