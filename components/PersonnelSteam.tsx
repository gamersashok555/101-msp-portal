"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { parseSteamId, type PersonnelPresence, type SteamPresence } from "@/lib/steam-presence";

const statuses: Record<SteamPresence, { label: string; title: string }> = {
  server: { label: "На сервере", title: "Steam подтвердил адрес RP-сервера" },
  gmod: { label: "В Garry’s Mod", title: "Игра запущена; присутствие на RP-сервере не подтверждено" },
  steam: { label: "В Steam", title: "Steam сообщает об активности; игра может быть скрыта" },
  offline: { label: "Не в сети", title: "Steam сообщает статус офлайн; пользователь также может быть невидим" },
  unknown: { label: "Недоступно", title: "Steam не предоставил данные или временно недоступен" },
  unlinked: { label: "Не привязан", title: "SteamID64 не указан" },
};

async function requestSteam(method: "GET" | "PUT", signal?: AbortSignal, body?: unknown) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Необходима авторизация.");
  const response = await fetch("/api/personnel/steam", {
    method,
    headers: { Authorization: "Bearer " + session.access_token, ...(body ? { "Content-Type": "application/json" } : {}) },
    cache: "no-store",
    signal,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "Не удалось связаться с порталом.");
  return result;
}

export function usePersonnelSteam(enabled: boolean) {
  const [records, setRecords] = useState<Record<string, PersonnelPresence>>({});
  const [ready, setReady] = useState(false);
  const [warning, setWarning] = useState("");
  const controller = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    try {
      const result = await requestSteam("GET", current.signal);
      if (current.signal.aborted) return;
      if (!Array.isArray(result.statuses)) throw new Error("Некорректный ответ портала.");
      setRecords(Object.fromEntries(result.statuses.map((row: PersonnelPresence) => [row.personnelId, row])));
      setWarning(typeof result.warning === "string" ? result.warning : "");
      setReady(true);
    } catch (error) {
      if (current.signal.aborted) return;
      setRecords({});
      setReady(false);
      setWarning(error instanceof Error ? error.message : "Не удалось загрузить игровые статусы.");
    }
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      controller.current?.abort();
    };
  }, [enabled, refresh]);
  return { records, ready, warning, refresh };
}

export function SteamBadge({ status }: { status?: SteamPresence }) {
  if (!status) return <span className="steam-presence steam-presence-unknown">—</span>;
  const detail = statuses[status];
  return <span className={"steam-presence steam-presence-" + status} title={detail.title}>
    <span className="steam-presence-dot" aria-hidden="true" />{detail.label}
  </span>;
}

export function SteamLinkDialog({ personnelId, name, steamId64, onClose, onSaved }: {
  personnelId: string; name: string; steamId64?: string; onClose: () => void; onSaved: () => void;
}) {
  const [value, setValue] = useState(steamId64 || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(nextValue: string) {
    if (busy) return;
    if (nextValue && !parseSteamId(nextValue)) {
      setError("Введите SteamID64 (17 цифр) или числовую HTTPS-ссылку на профиль Steam.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await requestSteam("PUT", undefined, { personnelId, steamId64: nextValue });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить привязку.");
    } finally { setBusy(false); }
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);
  return <div className="personnel-overlay">
    <div className="personnel-modal" role="dialog" aria-modal="true" aria-labelledby="steam-link-title">
      <div className="personnel-modal-heading">
        <h2 id="steam-link-title">Привязка Steam</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Закрыть">✕</button>
      </div>
      <p className="steam-link-name">{name}</p>
      <form onSubmit={event => { event.preventDefault(); void save(value.trim()); }}>
        <label htmlFor="steam-id64">SteamID64 или числовая ссылка на профиль</label>
        <input id="steam-id64" autoFocus autoComplete="off" maxLength={100} value={value}
          onChange={event => setValue(event.target.value)} placeholder="7656119…" required disabled={busy}/>
        <p className="steam-link-hint">Указывайте аккаунт, предоставленный военнослужащим для отображения игровой активности. Видимость статуса зависит от настроек Steam.</p>
        {error && <div className="login-error" role="alert">{error}</div>}
        <div className="personnel-modal-actions steam-link-actions">
          {steamId64 && <button type="button" className="personnel-edit" disabled={busy}
            onClick={() => { if (window.confirm("Удалить привязку Steam?")) void save(""); }}>Отвязать</button>}
          <button type="button" className="personnel-edit" disabled={busy} onClick={onClose}>Отмена</button>
          <button type="submit" className="primary-button" disabled={busy || !value.trim()}>{busy ? "Сохранение..." : "Сохранить"}</button>
        </div>
      </form>
    </div>
  </div>;
}
