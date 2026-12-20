export const SUPABASE_PROXY_PREFIX = "/api/supabase";

// Only SDK data/auth requests and signed-URL creation are proxied.
// Direct file transfers, OAuth navigation, and WebSockets keep their own routes.
export function isSupabaseProxyPath(path: string): boolean {
  return /^\/rest\/v1(?:\/|$)/.test(path) ||
    /^\/auth\/v1\/(?:token|user|logout)\/?$/.test(path) ||
    /^\/storage\/v1\/object\/sign(?:\/|$)/.test(path);
}
