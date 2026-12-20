import { fetchWithReadTimeout } from "./networkFetch";
import { isSupabaseProxyPath, SUPABASE_PROXY_PREFIX } from "./supabaseProxyPaths";

export function createSupabaseTransport(
  upstream: string,
  enabled: boolean,
  browserOrigin: () => string | undefined,
  request: typeof fetch = fetchWithReadTimeout,
): typeof fetch {
  return (input, init) => {
    const origin = enabled ? browserOrigin() : undefined;
    if (!origin) return request(input, init);

    const original = typeof Request !== "undefined" && input instanceof Request ? input : undefined;
    let url: URL;
    try {
      url = new URL(original ? original.url : String(input), origin);
      if (url.origin !== new URL(upstream).origin || !isSupabaseProxyPath(url.pathname)) {
        return request(input, init);
      }
    } catch {
      return request(input, init);
    }
    const target = new URL(SUPABASE_PROXY_PREFIX + url.pathname + url.search, origin);
    const options = { ...init, credentials: "omit" as const };
    if (original) return request(new Request(target, original), options);
    return request(target, options);
  };
}

export const supabaseTransport = createSupabaseTransport(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PROXY === "true",
  () => typeof window === "undefined" ? undefined : window.location.origin,
);
