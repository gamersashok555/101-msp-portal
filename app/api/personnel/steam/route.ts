import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { classifySteamPlayer, parseSteamId, type PersonnelPresence, type SteamPlayer } from "@/lib/steam-presence";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", Vary: "Authorization" } });
}

async function authorize(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !key) return { response: json({ error: "Сервер не настроен." }, 503) } as const;
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ") || !header.slice(7).trim()) return { response: json({ error: "Необходима авторизация." }, 401) } as const;
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const auth = createClient(url, anon, { ...options, global: { headers: { Authorization: header } } });
  const result = await auth.auth.getUser(header.slice(7));
  if (result.error || !result.data.user) return { response: json({ error: "Недействительная сессия." }, 401) } as const;
  const [role, active] = await Promise.all([auth.rpc("get_user_role"), auth.rpc("is_account_active")]);
  if (role.error || active.error || active.data !== true || !["admin", "officer", "instructor"].includes(role.data)) {
    return { response: json({ error: "Недостаточно полномочий." }, 403) } as const;
  }
  return { auth, db: createClient(url, key, options), canManage: role.data === "admin" || role.data === "officer" } as const;
}

type BatchResult = { players: Map<string, SteamPlayer>; ok: boolean };
const batchCache = new Map<string, { expires: number; promise: Promise<BatchResult> }>();
async function steamBatch(ids: string[], key: string): Promise<BatchResult> {
  const cacheKey = [...ids].sort().join(",");
  const now = Date.now();
  const cached = batchCache.get(cacheKey);
  if (cached && cached.expires > now) return cached.promise;
  if (batchCache.size >= 100) {
    for (const [k,v] of batchCache) if (v.expires <= now) batchCache.delete(k);
    if (batchCache.size >= 100) batchCache.delete(batchCache.keys().next().value!);
  }
  const promise = (async (): Promise<BatchResult> => {
    try {
      const url = new URL("https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/");
      url.searchParams.set("key", key);
      url.searchParams.set("steamids", cacheKey);
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000), redirect: "error" });
      if (!response.ok) return { players: new Map(), ok: false };
      const data = await response.json();
      if (!Array.isArray(data?.response?.players)) return { players: new Map(), ok: false };
      const allowed = new Set(ids);
      const players = new Map<string, SteamPlayer>();
      for (const p of data.response.players) {
        if (p && typeof p.steamid === "string" && allowed.has(p.steamid)) players.set(p.steamid, p);
      }
      return { players, ok: true };
    } catch { return { players: new Map(), ok: false }; }
  })();
  batchCache.set(cacheKey, { expires: now + 55_000, promise });
  return promise;
}

export async function GET(request: NextRequest) {
  try {
    const access = await authorize(request);
    if ("response" in access) return access.response;
    const { auth, db, canManage } = access;
    // Respect the same personnel visibility policies as the registry.
    const ids: string[] = [];
    for (let start = 0;; start += 500) {
      const result = await auth.from("personnel").select("id").order("id").range(start, start + 499);
      if (result.error) return json({ error: "Не удалось получить личный состав." }, 503);
      ids.push(...result.data.map(row => String(row.id)));
      if (result.data.length < 500) break;
    }
    const links: { personnel_id: string; steam_id64: string }[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      const result = await db.from("personnel_steam_accounts").select("personnel_id,steam_id64").in("personnel_id", ids.slice(i, i + 100));
      if (result.error) return json({ error: "Не удалось загрузить привязки Steam." }, 503);
      links.push(...result.data);
    }
    const apiKey = process.env.STEAM_API_KEY;
    const steamIds = [...new Set(links.map(link => link.steam_id64).filter(id => parseSteamId(id) === id))].sort();
    const players = new Map<string, SteamPlayer>();
    let warning = "";
    if (!apiKey) warning = "Steam API не настроен.";
    else {
      for (let i = 0; i < steamIds.length; i += 100) {
        const batch = await steamBatch(steamIds.slice(i, i + 100), apiKey);
        for (const [id, player] of batch.players) players.set(id, player);
        if (!batch.ok) warning = "Не удалось получить часть данных Steam. Статусы могут быть недоступны.";
      }
    }
    const statuses: PersonnelPresence[] = links.map(link => ({
      personnelId: link.personnel_id,
      status: classifySteamPlayer(players.get(link.steam_id64)),
      ...(canManage ? { steamId64: link.steam_id64 } : {}),
    }));
    return json({ statuses, warning });
  } catch {
    return json({ error: "Не удалось загрузить игровые статусы." }, 503);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const access = await authorize(request);
    if ("response" in access) return access.response;
    if (!access.canManage) return json({ error: "Недостаточно полномочий." }, 403);
    const body = await request.json().catch(() => null);
    const personnelId = body?.personnelId;
    if (typeof personnelId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(personnelId)) {
      return json({ error: "Некорректная запись личного состава." }, 400);
    }
    const steamId = body?.steamId64 === "" ? "" : parseSteamId(body?.steamId64);
    if (steamId === null) return json({ error: "Укажите корректный SteamID64 или ссылку steamcommunity.com/profiles/…." }, 400);
    const target = await access.auth.from("personnel").select("id").eq("id", personnelId).maybeSingle();
    if (target.error || !target.data) return json({ error: "Запись не найдена или недоступна." }, 404);
    const result = steamId
      ? await access.db.from("personnel_steam_accounts").upsert({ personnel_id: personnelId, steam_id64: steamId }, { onConflict: "personnel_id" })
      : await access.db.from("personnel_steam_accounts").delete().eq("personnel_id", personnelId);
    if (result.error) {
      return result.error.code === "23505"
        ? json({ error: "Этот SteamID64 уже привязан к другому военнослужащему." }, 409)
        : json({ error: "Не удалось сохранить привязку Steam." }, 503);
    }
    return json({ success: true });
  } catch { return json({ error: "Не удалось сохранить привязку Steam." }, 503); }
}
