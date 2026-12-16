"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./order-lifecycle.css";

type Item = { id: string; report_number: string; title: string | null; can_delete?: boolean; deletion_blockers?: string[]; history_count?: number; orders_count?: number; training_enrollments_count?: number; has_resolution?: boolean };
export default function ReportLifecycleDialog({ ids, restore = false, items = [], onClose, onDone }: { ids: string[]; restore?: boolean; items?: Item[]; onClose: () => void; onDone: (count: number) => void }) {
  const [preview, setPreview] = useState<Item[]>(restore ? items : []);
  const [loading, setLoading] = useState(!restore);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const word = restore ? "ВОССТАНОВИТЬ" : "УДАЛИТЬ";
  useEffect(() => {
    if (restore) return;
    let live = true;
    void (async () => { try {
      const { data, error } = await supabase.rpc("admin_preview_report_deletion", { p_report_ids: ids });
      if (error) throw error;
      if (!Array.isArray(data) || data.length !== ids.length || !ids.every(id => data.some((x: Item) => x.id === id))) throw new Error("Некорректный ответ предпросмотра");
      if (live) setPreview(data);
    } catch (e) { if (live) setError((e as Error).message || "Ошибка предпросмотра"); }
    finally { if (live) setLoading(false); } })();
    return () => { live = false; };
  }, [ids, restore]);
  const allowed = !loading && preview.length === ids.length && ids.length > 0 && ids.length <= 500 && (restore || preview.every(x => x.can_delete === true));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !allowed || confirmation !== word || !reason.trim() || reason.trim().length > 2000) return;
    setBusy(true); setError("");
    try {
      const { data, error } = await supabase.rpc(restore ? "admin_restore_reports" : "admin_delete_reports", { p_report_ids: ids, p_reason: reason.trim(), p_confirmation: confirmation });
      if (error) throw error;
      const count = restore ? data?.restored_count : data?.deleted_count;
      if (data?.success !== true || count !== ids.length) throw new Error("Неожиданный ответ сервера. Обновите список перед повторной попыткой.");
      onDone(count);
    } catch (e) { setError((e as Error).message || "Ошибка операции"); }
    finally { setBusy(false); }
  }
  return <div className="ol-overlay"><section className="panel ol-dialog" role="dialog" aria-modal="true" aria-label={restore ? "Восстановление рапортов" : "Удаление рапортов"}>
    <h2>{restore ? "Восстановление рапортов" : "Перемещение в корзину"}</h2>
    <p>Выбрано: {ids.length}. {restore ? "Исходные статусы и резолюции сохраняются." : "История сохраняется. Связанные с приказами или зачислением рапорты удалить нельзя."}</p>
    {loading && <p>Проверка зависимостей…</p>}
    <div className="ol-preview">{preview.map(x => <div key={x.id} className="ol-item"><strong>№ {x.report_number} — {x.title || "Рапорт"}</strong>{!restore && <><small>История: {x.history_count ?? 0} · Приказы: {x.orders_count ?? 0} · Зачисления: {x.training_enrollments_count ?? 0} · Резолюция: {x.has_resolution ? "есть" : "нет"}</small>{x.can_delete !== true && <div className="orders-error">{x.deletion_blockers?.join("; ") || "Удаление недоступно"}</div>}</>}</div>)}</div>
    {error && <p role="alert" className="orders-error">{error}</p>}
    <form onSubmit={submit} className="ol-form"><fieldset disabled={busy || !allowed}><div className="order-field"><label htmlFor="ol-reason">Причина *</label><textarea id="ol-reason" required maxLength={2000} rows={3} value={reason} onChange={e => setReason(e.target.value)}/></div><div className="order-field"><label htmlFor="ol-confirm">Введите {word}</label><input id="ol-confirm" required autoComplete="off" value={confirmation} onChange={e => setConfirmation(e.target.value)}/></div></fieldset><div className="orders-actions"><button type="button" className="orders-refresh" disabled={busy} onClick={onClose}>Отмена</button><button className={restore ? "orders-create" : "ol-danger"} disabled={busy || !allowed || !reason.trim() || confirmation !== word}>{busy ? "Выполняется…" : restore ? "Восстановить" : "Удалить"}</button></div></form>
  </section></div>;
}
