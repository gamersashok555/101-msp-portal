import "server-only";
import { KMB_ENABLED } from "@/lib/features";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { createClient } from "@supabase/supabase-js";


const MAX_BODY_BYTES = 16_384;
const MAX_TOKEN = 2048;
const HEX_CODE = /^[a-f0-9]{64}$/i;
const CONTROL = /[\u0000-\u001f\u007f]/;
const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
type RecordValue = Record<string, unknown>;
type Config = { url: string; key: string; secret: string; rateSecret: string; allowedHosts: Set<string>; production: boolean };
const response = (body: RecordValue, status = 200, extra?: Record<string, string>) =>
  Response.json(body, { status, headers: { ...headers, ...extra } });
const fail = (status: number, error: string, message: string, extra?: Record<string, string>) =>
  response({ ok: false, error, message }, status, extra);
const unavailable = () => fail(503, "unavailable", "Сервис заявок временно недоступен. Обратитесь к администрации.");
function object(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function getConfig(): Config | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secret = process.env.KMB_TURNSTILE_SECRET_KEY || process.env.TURNSTILE_SECRET_KEY;
  const rateSecret = process.env.KMB_RATE_LIMIT_SECRET;
  const production = process.env.NODE_ENV === "production";
  const allowedHosts = new Set((process.env.KMB_ALLOWED_HOSTNAMES || (!production ? "localhost,127.0.0.1" : ""))
    .split(",").map(host => host.trim().toLowerCase()).filter(Boolean));
  if (!url || !key || !secret || !rateSecret || !/^[a-f0-9]{64}$/i.test(rateSecret) || !allowedHosts.size) return null;
  try { if (new URL(url).protocol !== "https:") return null; } catch { return null; }
  // The production implementation trusts only the verified Vercel request IP.
  if (production && process.env.VERCEL !== "1") return null;
  return { url,key,secret,rateSecret,allowedHosts,production };
}
function requestHost(req: Request, config: Config): string | null {
  try {
    const raw = req.headers.get("origin");
    if (!raw) return null;
    const origin = new URL(raw);
    const host = req.headers.get("host")?.toLowerCase();
    if (!host || origin.host.toLowerCase() !== host || !config.allowedHosts.has(origin.hostname.toLowerCase())) return null;
    if (origin.protocol !== "https:" && (config.production || !["localhost","127.0.0.1"].includes(origin.hostname))) return null;
    return origin.hostname.toLowerCase();
  } catch { return null; }
}
function clientIp(req: Request, config: Config): { value: string; remoteip?: string } | null {
  if (process.env.VERCEL === "1") {
    const value = req.headers.get("x-vercel-forwarded-for")?.trim().toLowerCase();
    // Do not accept client-supplied forwarding chains as a fallback.
    return value && isIP(value) ? { value, remoteip: value } : null;
  }
  // Local dev requests share a fixed rate-limit bucket; never trust arbitrary proxy headers.
  return config.production ? null : { value: "local-development" };
}
async function boundedJson(req: Request): Promise<unknown> {
  const length = req.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) throw new Error("size");
  const reader = req.body?.getReader();
  if (!reader) throw new Error("body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) { await reader.cancel(); throw new Error("size"); }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally { reader.releaseLock(); }
}
function field(value: unknown, min: number, max: number, multiline = false): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (v.length < min || v.length > max) return null;
  if (CONTROL.test(multiline ? v.replace(/[\r\n\t]/g,"") : v)) return null;
  return v;
}
async function verifyCaptcha(config: Config, token: string, hostname: string, mode: "submit" | "track", remoteip?: string): Promise<boolean> {
  const data = new URLSearchParams({ secret: config.secret, response: token });
  if (remoteip) data.set("remoteip", remoteip);
  try {
    const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", body: data, cache: "no-store", signal: AbortSignal.timeout(8000)
    });
    if (!result.ok) return false;
    const json: unknown = await result.json();
    return object(json) && json.success === true && json.hostname === hostname && json.action === `kmb_${mode}`;
  } catch { return false; }
}

// Preserve the POST-only API contract when enabled; otherwise return 404 for
// all standard methods, without reading Turnstile or Supabase configuration.
function unavailableMethod() {
  return KMB_ENABLED
    ? fail(405, "method_not_allowed", "Method not allowed", { Allow: "POST, OPTIONS" })
    : fail(404, "not_found", "Not found");
}
export async function GET() { return unavailableMethod(); }
export async function HEAD() { return new Response(null, {status: KMB_ENABLED ? 405 : 404, headers}); }
export async function PUT() { return unavailableMethod(); }
export async function PATCH() { return unavailableMethod(); }
export async function DELETE() { return unavailableMethod(); }
export async function OPTIONS() {
  return KMB_ENABLED ? new Response(null,{status:204,headers:{...headers,Allow:"POST, OPTIONS"}}) : unavailableMethod();
}

export async function POST(req: Request) {
  if (!KMB_ENABLED) return fail(404, "not_found", "Not found");
  const config = getConfig();
  if (!config) {
  console.error("[KMB] Invalid configuration", {
    supabaseUrl: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    turnstileSecret: !!(
      process.env.KMB_TURNSTILE_SECRET_KEY ||
      process.env.TURNSTILE_SECRET_KEY
    ),
    rateSecretValid: /^[a-f0-9]{64}$/i.test(
      process.env.KMB_RATE_LIMIT_SECRET || ""
    ),
    allowedHosts: !!process.env.KMB_ALLOWED_HOSTNAMES,
    vercel: process.env.VERCEL === "1"
  });

  return unavailable();
}
  const hostname = requestHost(req, config);
  if (!hostname) return fail(403,"origin","Запрос отклонён. Откройте портал с его официального адреса.");
  const ip = clientIp(req, config);
  if (!ip) {
  console.error("[KMB] Failed to determine client IP");
  return unavailable();
}
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return fail(415,"invalid_data","Некорректный формат запроса.");
  let body: unknown;
  try { body = await boundedJson(req); }
  catch { return fail(400,"invalid_data","Некорректные данные запроса."); }
  if (!object(body) || (body.mode !== "submit" && body.mode !== "track"))
    return fail(400,"invalid_data","Некорректный запрос.");
  const mode = body.mode;
  const token = field(body.captchaToken,1,MAX_TOKEN);
  if (!token) return fail(400,"captcha","Пройдите проверку безопасности.");
  const args: RecordValue = {};
  if (mode === "submit") {
    const last = field(body.lastName,1,80);
    const first = field(body.firstName,1,80);
    const patronymic = field(body.patronymic,1,80);
    const discord = field(body.discord,1,100);
    const steam = field(body.steamId64,17,17);
    const info = field(body.additionalInfo ?? "",0,2000,true);
    if (!last || !first || !patronymic || !discord || !steam || !/^\d{17}$/.test(steam) || info === null)
      return fail(400,"invalid_data","Проверьте заполнение всех обязательных полей. SteamID64 должен состоять из 17 цифр.");
    Object.assign(args,{ p_last_name:last,p_first_name:first,p_patronymic:patronymic,p_discord_contact:discord,p_steam_id64:steam,p_additional_info:info||null });
  } else {
    const code = field(body.trackingCode,64,64);
    if (!code || !HEX_CODE.test(code)) return fail(400,"invalid_data","Введите полный секретный код из 64 символов.");
    args.p_tracking_code = code.toLowerCase();
  }
  if (!await verifyCaptcha(config,token,hostname,mode,ip.remoteip))
    return fail(400,"captcha","Не удалось пройти проверку безопасности. Повторите проверку.");
  args.p_rate_hash = createHmac("sha256",Buffer.from(config.rateSecret,"hex")).update(ip.value).digest("hex");
  try {
    const admin = createClient(config.url,config.key,{
      auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    });
    const result = await admin.rpc(mode==="submit"?"kmb_submit_application":"kmb_track_application",args)
      .abortSignal(AbortSignal.timeout(15_000));
    if (result.error || !object(result.data)) {
  console.error("[KMB] RPC failed", {
    code: result.error?.code,
    message: result.error?.message,
    validResponse: object(result.data)
  });

  return unavailable();
}
    const data = result.data;
    if (data.ok !== true) {
      switch (data.error) {
        case "rate_limited": {
          const seconds = typeof data.retry_after === "number" && Number.isFinite(data.retry_after) ? Math.min(3600,Math.max(1,Math.ceil(data.retry_after))) : 60;
          return fail(429,"rate_limited",`Слишком много попыток. Повторите через ${Math.ceil(seconds/60)} мин.`,{"Retry-After":String(seconds)});
        }
        case "duplicate":return fail(409,"duplicate","Заявка уже могла быть подана. Проверьте её по сохранённому коду или обратитесь в учебную часть.");
        case "invalid_data":return fail(400,"invalid_data","Проверьте заполнение полей заявки.");
        case "not_found":return fail(404,"not_found","Заявка с таким секретным кодом не найдена.");
        default:return unavailable();
      }
    }
    if (mode === "submit") {
      if (typeof data.tracking_code !== "string" || !HEX_CODE.test(data.tracking_code)) return unavailable();
      return response({ok:true,status:"pending",status_label:"На рассмотрении",tracking_code:data.tracking_code},201);
    }
    // Return only the status and the contact fields expressly allowed by the database RPC.
    const appStatus = data.application_status;
    if (appStatus!=="pending" && appStatus!=="approved" && appStatus!=="rejected") return unavailable();
    const cadetStatus = data.cadet_status;
    const labels: Record<string,string> = { waiting:"Ожидает проведения КМБ", awaiting_results:"Ожидает результатов",passed:"КМБ пройден" };
    const statusLabel = appStatus==="pending"?"На рассмотрении":appStatus==="rejected"?"Заявка отклонена":typeof cadetStatus==="string"?labels[cadetStatus]:undefined;
    if (!statusLabel) return unavailable();
    const text = (value:unknown):string|null => typeof value==="string"?value:null;
    return response({ok:true,application_status:appStatus,
      status_label:statusLabel,
      cadet_status:appStatus==="approved"?cadetStatus:null,
      rejection_reason:appStatus==="rejected"?text(data.rejection_reason):null,
      responsible_name:appStatus==="approved"&&cadetStatus!=="passed"?text(data.responsible_name):null,
      responsible_discord:appStatus==="approved"&&cadetStatus!=="passed"?text(data.responsible_discord):null});
  } catch (error) {
  console.error("[KMB] Unexpected error",
    error instanceof Error ? error.name : "UnknownError"
  );
  return unavailable();
}
}
