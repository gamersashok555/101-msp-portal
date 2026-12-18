"use client";

import { useState } from "react";
import { supabase } from "../lib/supabase";
import { KMB_ENABLED, isKmbDataCategory } from "@/lib/features";
import "./category-deletion.css";

type Check = { success: boolean; category: string; total_count: number; can_restore: boolean; tables: Record<string, { total_count: number; existing_conflicts: number; duplicate_ids: number; invalid_ids: number }> };
const names: Record<string,string> = { awards: "Награды", penalties: "Взыскания", training: "Учебные записи", order_training_enrollments: "Связи приказов с зачислениями", personnel: "Личный состав", cadets: "Реестр курсантов", exams: "Аттестация", graduations: "Выпуск курсантов", training_enrollments: "Реестр курсантов", training_progress: "Успеваемость", training_lesson_participants: "Участники занятий", order_graduations: "Выпуск курсантов" };

export default function CategoryRestore({ role }: { role: string }) {
  const [backup, setBackup] = useState<Record<string, unknown> | null>(null);
  const [filename, setFilename] = useState("");
  const [check, setCheck] = useState<Check | null>(null);
  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<number | null>(null);
  const canRestore = role === "admin" && !busy && backup !== null && check?.can_restore === true && reason.trim().length > 0 && reason.trim().length <= 2000 && confirmation === "ВОССТАНОВИТЬ" && accepted;

  async function loadFile(file?: File) {
    if (busy || role !== "admin") return;
    setBackup(null); setCheck(null); setResult(null); setError(""); setFilename(""); setReason(""); setConfirmation(""); setAccepted(false);
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error("Размер файла превышает 20 МБ.");
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Некорректный JSON.");
      if (parsed.format_version !== (parsed.category === "personnel" ? "2.0" : "1.0")) throw new Error("Неподдерживаемая версия резервной копии.");
      if (parsed.category === "personnel" && (!parsed.preserved_links || !Number.isSafeInteger(parsed.preserved_links_count))) throw new Error("Отсутствуют сведения о привязках.");
      if (!KMB_ENABLED && isKmbDataCategory(parsed.category)) throw new Error("Категория резервной копии недоступна.");
      setBackup(parsed); setFilename(file.name);
    } catch (e) { setError(e instanceof Error ? e.message : "Не удалось прочитать файл."); }
    finally { setBusy(false); }
  }

  async function inspect() {
    if (!backup || busy || role !== "admin" || (!KMB_ENABLED && isKmbDataCategory(backup.category))) return;
    setBusy(true); setError(""); setCheck(null); setConfirmation(""); setAccepted(false);
    try {
      const { data, error } = await supabase.rpc("admin_check_category_restore", { p_backup: backup });
      if (error) throw new Error(error.message);
      if (!data?.success || data.category !== backup.category || typeof data.can_restore !== "boolean" || !data.tables || !Number.isSafeInteger(data.total_count)) throw new Error("Некорректный ответ сервера.");
      setCheck(data as Check);
    } catch (e) { setError(e instanceof Error ? e.message : "Ошибка проверки."); }
    finally { setBusy(false); }
  }

  async function restore() {
    if (!canRestore || !backup || !check || (!KMB_ENABLED && isKmbDataCategory(backup.category))) return;
    setBusy(true); setError("");
    try {
      const { data, error } = await supabase.rpc("admin_restore_category_data", { p_backup: backup, p_reason: reason.trim(), p_confirmation: confirmation });
      if (error) throw new Error(error.message);
      if (!data?.success || data.category !== check.category || data.restored_count !== check.total_count) throw new Error("Результат не подтверждён. Проверьте журнал аудита перед повторной попыткой.");
      setResult(data.restored_count); setBackup(null); setFilename("");
    } catch (e) { setError(e instanceof Error ? e.message : "Ошибка восстановления."); }
    finally { setCheck(null); setConfirmation(""); setAccepted(false); setBusy(false); }
  }

  if (role !== "admin") return <p role="alert">Недостаточно полномочий.</p>;
  return <section className="cd-root">
    <header className="cd-header"><div><h2>Восстановление данных</h2><p>Импорт резервной копии категории из JSON.</p></div></header>
    <div className="cd-warning"><strong>Используйте только доверенные резервные копии.</strong><p>Существующие записи не перезаписываются. При конфликте сервер отклоняет операцию.</p></div>
    <div className="cd-section"><h3>1. Выбор файла</h3><div className="cd-field"><label htmlFor="cr-file">Резервная копия JSON (до 20 МБ)</label><input id="cr-file" type="file" accept=".json,application/json" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; void loadFile(file); }} /></div>{filename && <p>{filename} · формат {String(backup?.format_version)}</p>}{backup?.category === "personnel" && <div className="cd-warning"><strong>Восстановление личного состава</strong><p>Привязок в файле: {String(backup.preserved_links_count)}. Привязки будут восстановлены при отсутствии конфликтов. При ошибке сервер отменит операцию.</p></div>}<button type="button" className="cd-button" disabled={!backup || busy} onClick={inspect}>{busy ? "Обработка..." : "Проверить резервную копию"}</button></div>
    {error && <div className="cd-error" role="alert">{error}</div>}
    {check && <div className="cd-section"><h3>2. Предпросмотр восстановления</h3><div className="cd-summary"><span>Категория</span><strong>{names[check.category] || check.category}</strong><span>Всего записей</span><strong>{check.total_count}</strong></div><div className="cd-table-wrapper"><table className="cd-table"><thead><tr><th>Таблица</th><th>Записи</th><th>Конфликты</th><th>Дубликаты</th><th>Некорректные ID</th></tr></thead><tbody>{Object.entries(check.tables).map(([table, row]) => <tr key={table}><td>{names[table] || table}</td><td>{row.total_count}</td><td>{row.existing_conflicts}</td><td>{row.duplicate_ids}</td><td>{row.invalid_ids}</td></tr>)}</tbody></table></div><small>Внешние ключи и остальные ограничения проверяются при вставке.</small>{!check.can_restore && <div className="cd-error">Обнаружены конфликты. Восстановление заблокировано.</div>}</div>}
    {check?.can_restore && <div className="cd-section"><h3>3. Подтверждение восстановления</h3><div className="cd-field"><label htmlFor="cr-reason">Причина восстановления</label><textarea id="cr-reason" maxLength={2000} disabled={busy} value={reason} onChange={e => setReason(e.target.value)} /></div><div className="cd-field"><label htmlFor="cr-confirm">Введите ВОССТАНОВИТЬ</label><input id="cr-confirm" disabled={busy} value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="off" /></div><label className="cd-checkbox"><input type="checkbox" disabled={busy} checked={accepted} onChange={e => setAccepted(e.target.checked)} /><span>Подтверждаю восстановление записей из доверенной копии.</span></label><div className="cd-actions"><button type="button" className="cd-button" disabled={busy} onClick={() => {setCheck(null); setConfirmation(""); setAccepted(false);}}>Отмена</button><button type="button" className="cd-button" disabled={!canRestore} onClick={restore}>{busy ? "Восстановление..." : `Восстановить (${check.total_count})`}</button></div></div>}
    {result !== null && <div className="cd-success" role="status"><h3>Восстановление завершено</h3><p>Восстановлено записей: {result}. Операция внесена в журнал аудита.</p></div>}
  </section>;
}
