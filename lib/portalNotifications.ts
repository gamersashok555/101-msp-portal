import { supabase } from "./supabase";
import { KMB_ENABLED, isKmbNotice } from "./features";

export type Notice = {
  id: string; title: string; message: string; category: string; priority: string;
  is_read: boolean; created_at: string; entity_type?: string | null; entity_id?: string | null;
};
type Filters = { p_limit: number; p_offset?: number; p_unread_only?: boolean; p_category?: string | null };
type NoticePage = { items: Notice[]; total_count: number; unread_count: number };

// The existing RPC is retained. When KMB is disabled, filter before
// pagination and count calculation, not after rendering a server page.
async function visibleNotices(): Promise<Notice[]> {
  const items = new Map<string, Notice>();
  let offset = 0;
  for (;;) {
    const { data, error } = await supabase.rpc("get_notifications", {
      p_limit: 100, p_offset: offset, p_unread_only: false, p_category: null,
    });
    if (error) throw error;
    const batch = data?.items as Notice[] | undefined;
    if (!Array.isArray(batch)) throw new Error("Некорректный ответ сервера.");
    if (!batch.length) break;
    const prev = items.size;
    for (const item of batch) items.set(item.id, item);
    if (prev === items.size) throw new Error("Не удалось загрузить все уведомления.");
    offset += batch.length;
    if (Number.isFinite(Number(data.total_count)) && offset >= Number(data.total_count)) break;
  }
  return [...items.values()].filter(item => !isKmbNotice(item));
}

export async function getPortalNotifications(args: Filters): Promise<{ data: NoticePage | null; error: {message: string} | null }> {
  if (KMB_ENABLED) {
    const { data, error } = await supabase.rpc("get_notifications", args);
    return { data, error };
  }
  try {
    const visible = await visibleNotices();
    const filtered = visible.filter(item =>
      (!args.p_unread_only || !item.is_read) && (!args.p_category || item.category === args.p_category)
    );
    const offset = args.p_offset ?? 0;
    return { data: {
      items: filtered.slice(offset, offset + args.p_limit),
      total_count: filtered.length,
      unread_count: visible.filter(item => !item.is_read).length,
    }, error: null };
  } catch (e) {
    return { data: null, error: { message: (e as {message?: string})?.message ?? "Не удалось загрузить уведомления." } };
  }
}

export async function markPortalNotifications(id?: string, unread = false): Promise<{error: { message: string } | null}> {
  if (id) return supabase.rpc(unread ? "mark_notification_unread" : "mark_notification_read", {p_notification_id: id});
  if (KMB_ENABLED) return supabase.rpc("mark_all_notifications_read");
  try {
    // Don't change the read status of hidden historic KMB notices.
    const items = (await visibleNotices()).filter(item => !item.is_read);
    for (const item of items) {
      const { error } = await supabase.rpc("mark_notification_read", {p_notification_id: item.id});
      if (error) throw error;
    }
    return { error: null };
  } catch (e) {
    return { error: {message: (e as {message?: string})?.message ?? "Не удалось обновить уведомления."} };
  }
}
