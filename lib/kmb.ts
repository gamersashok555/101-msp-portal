import { supabase } from "./supabase";
import { KMB_ENABLED } from "./features";

export type KmbTab = "applications" | "cadets" | "sessions";
export type KmbTarget = { tab: KmbTab; id?: string };
export function kmbNoticeTarget(n: { entity_type?: string | null; entity_id?: string | null }): KmbTarget | undefined {
  if (!KMB_ENABLED) return undefined;
  const tabs: Record<string, KmbTab> = { kmb_application: "applications", kmb_cadet: "cadets", kmb_session: "sessions" };
  const tab = tabs[n.entity_type || ""];
  return tab ? { tab, id: n.entity_id || undefined } : undefined;
}
export type CadetStatus = "waiting" | "awaiting_results" | "passed";
export type SessionStatus = "planned" | "active" | "completed" | "cancelled";
export const cadetLabels: Record<CadetStatus, string> = { waiting: "Ожидает проведения КМБ", awaiting_results: "Ожидает результатов", passed: "КМБ пройден" };
export const sessionLabels: Record<SessionStatus, string> = { planned: "Запланировано", active: "В процессе проведения", completed: "Завершено", cancelled: "Отменено" };
export const applicationLabels = { pending: "На рассмотрении", approved: "Принята", rejected: "Отклонена" } as const;

export type Page<T> = { items: T[]; total_count: number; has_more: boolean };
export type Application = {
  id: string; full_name: string; discord_contact: string; steam_id64: string; additional_info: string | null;
  status: keyof typeof applicationLabels; cadet_status: CadetStatus | null; reviewer_name: string | null;
  reviewed_at: string | null; rejection_reason: string | null; responsible_name: string | null; can_review: boolean;
  created_at: string; updated_at: string; cadet_id: string | null;
};
export type Cadet = {
  id: string; full_name: string; discord_contact: string | null; steam_id64: string | null;
  source: "manual" | "application"; responsible_name: string; responsible_profile_id: string | null;
  status: CadetStatus; notes: string | null; personnel_id: string | null; in_open_session: boolean;
  created_at: string; updated_at: string; graduated_game_date: string | null;
};
export type Responsible = { profile_id: string; full_name: string; role: "officer" | "instructor"; is_self: boolean; contact_configured: boolean };
export type Person = { id: string; full_name: string };
export type Session = {
  id: string; title: string; game_date: string; scheduled_at: string; status: SessionStatus;
  responsible_profile_id: string | null; responsible_name: string; created_by_name: string;
  participant_count: number; subject_count: number; subjects_with_evidence: number;
  started_at: string | null; evidence_completed_at: string | null; completed_at: string | null;
  updated_at: string; notes?: string | null; cancellation_reason?: string | null;
};
export type Evidence = { id: string; type: "photo" | "video"; file_path: string | null; file_name: string | null; file_size: number | null; mime_type: string | null; url: string | null; comment: string | null; uploaded_by_name: string; updated_at: string };
export type EvidenceDraft = { id?: string; type: "photo" | "video"; file_path?: string; file_name?: string; url?: string; comment: string; localKey: string };
export type Subject = { id: string; subject_id: number; subject_name: string; evidence: Evidence[] };
export type Participant = { id: string; cadet_id: string; full_name: string; cadet_status: CadetStatus; result: "passed" | "failed" | null; failure_reason: string | null; result_notes: string | null; evaluator_name: string | null; evaluated_at: string | null; updated_at: string; released_at: string | null };
export type SessionDetail = { session: Session; participants: Participant[]; subjects: Subject[]; can_manage: boolean; can_conduct: boolean; can_reassign: boolean; can_edit_completed: boolean };

export function errorText(error: unknown): string {
  const message = (error as { message?: string } | null)?.message;
  return message || "Не удалось выполнить запрос. Проверьте подключение и обновите данные.";
}
export async function kmbRpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!KMB_ENABLED) throw new Error("Not found");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const { data, error } = await supabase.rpc(name, args).abortSignal(controller.signal);
    if (error) throw new Error(controller.signal.aborted ? "Запрос занял слишком много времени. Обновите данные перед повтором." : error.message);
    return data as T;
  } finally { clearTimeout(timer); }
}
export async function allCadets(status: CadetStatus | null = null): Promise<Cadet[]> {
  const result: Cadet[] = [];
  for (let offset = 0; offset < 10000; offset += 100) {
    const page = await kmbRpc<Page<Cadet>>("kmb_list_cadets", { p_status: status, p_limit: 100, p_offset: offset });
    result.push(...page.items);
    if (!page.has_more) break;
  }
  return result;
}
export async function activePersonnel(): Promise<Person[]> {
  const result: Person[] = [];
  for (let offset = 0; offset < 10000; offset += 500) {
    const { data, error } = await supabase.from("personnel").select("id,full_name").eq("status", "На службе").order("full_name").order("id").range(offset, offset + 499);
    if (error) throw error;
    result.push(...(data || []));
    if ((data || []).length < 500) break;
  }
  return result;
}
export function normalizedName(name: string) { return name.trim().replace(/\s+/g," ").toLocaleLowerCase("ru-RU"); }
export function displayDate(date: string | null | undefined) {
  return date ? date.slice(0,10).split("-").reverse().join(".") : "—";
}
export function actualTime(date: string | null | undefined) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("ru-RU",{timeZone:"Europe/Moscow",dateStyle:"short",timeStyle:"short"}).format(new Date(date));
}
function parts(date: Date) {
  const result = Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Moscow",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date).map(p=>[p.type,p.value]));
  return { year:Number(result.year), month:result.month, day:result.day, hour:result.hour, minute:result.minute };
}
export function gameSchedule(actual = new Date()) {
  const p = parts(actual);
  return { date:`1987-${p.month}-${p.month==="02" && p.day==="29" ? "28":p.day}`, time:`${p.hour}:${p.minute}` };
}
export function scheduledTimestamp(date: string,time: string,original?: string) {
  if (!/^1987-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new Error("Укажите игровую дату 1987 года и время.");
  const validationDate=new Date(date+"T00:00:00Z");
  if(!Number.isFinite(validationDate.getTime())||validationDate.toISOString().slice(0,10)!==date||Number(time.slice(0,2))>23||Number(time.slice(3))>59) throw new Error("Некорректная дата или время.");
  const day = date.slice(5);
  const now = parts(new Date());
  const old=original?parts(new Date(original)):undefined;
  const oldDay=old?`${old.month}-${old.month==="02"&&old.day==="29"?"28":old.day}`:undefined;
  let year=old&&day===oldDay?old.year:now.year;
  if((!old||day!==oldDay)&&day<`${now.month}-${now.day}`)year++;
  const actual = new Date(`${year}-${day}T${time}:00+03:00`);
  if(!Number.isFinite(actual.getTime())) throw new Error("Некорректная дата.");
  return actual.toISOString();
}
export const staffRole = (role: string) => role === "officer" || role === "instructor";

export type StaffOverview = { personnel_id: string; active_cadets: number; passed_cadets: number; completed_sessions: number };
