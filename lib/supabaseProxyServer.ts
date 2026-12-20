import { isSupabaseProxyPath, SUPABASE_PROXY_PREFIX } from "./supabaseProxyPaths";

const requestHeaders = [
  "accept", "accept-profile", "apikey", "authorization", "content-type", "content-profile",
  "content-disposition", "prefer", "range", "range-unit", "x-client-info", "x-supabase-api-version",
  "x-upsert", "x-metadata", "x-supabase-client-platform", "x-supabase-client-platform-version",
  "x-supabase-client-runtime", "x-supabase-client-runtime-version",
];
const responseHeaders = [
  "content-type", "content-range", "range-unit", "content-disposition", "preference-applied",
  "retry-after", "www-authenticate", "x-supabase-api-version", "x-sb-error-code",
];

const noStore = {
  "Cache-Control": "private, no-store, max-age=0",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
};

function problem(status: number, message: string) {
  return Response.json({ message }, { status, headers: noStore });
}

function copyHeaders(source: Headers, names: string[], target = new Headers()) {
  for (const name of names) {
    const value = source.get(name);
    if (value !== null) target.set(name, value);
  }
  return target;
}

export async function proxySupabaseRequest(
  request: Request,
  config: { enabled: boolean; upstream?: string; publicKey?: string },
  upstreamFetch: typeof fetch = (...args) => globalThis.fetch(...args),
): Promise<Response> {
  if (!config.enabled) return problem(404, "Not found");
  if (!config.upstream || !config.publicKey) return problem(503, "Data gateway unavailable");

  const incoming = new URL(request.url);
  if (!incoming.pathname.startsWith(SUPABASE_PROXY_PREFIX + "/")) return problem(404, "Not found");
  const path = incoming.pathname.slice(SUPABASE_PROXY_PREFIX.length);
  if (!isSupabaseProxyPath(path)) return problem(404, "Not found");
  if (!["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    return problem(405, "Method not allowed");
  }

  // This gateway never supplies service-role credentials and accepts only our public API key.
  if (request.headers.get("apikey") !== config.publicKey) return problem(401, "Invalid API key");
  if (request.headers.get("sec-fetch-site") === "cross-site") return problem(403, "Cross-site request denied");

  let target: URL;
  try {
    const upstream = new URL(config.upstream);
    if (upstream.protocol !== "https:" || upstream.username || upstream.password) {
      return problem(503, "Data gateway unavailable");
    }
    target = new URL(path + incoming.search, upstream.origin);
    if (target.origin !== upstream.origin || !isSupabaseProxyPath(target.pathname)) {
      return problem(404, "Not found");
    }
  } catch {
    return problem(503, "Data gateway unavailable");
  }

  try {
    // Only the SDK's necessary headers are forwarded. No portal cookies, credentials,
    // forwarded-IP assertions, or service-role key are added. Supabase still enforces RLS.
    const options: RequestInit & { duplex?: "half" } = {
      method: request.method,
      headers: copyHeaders(request.headers, requestHeaders),
      cache: "no-store",
      redirect: "manual",
      signal: request.signal,
    };
    if (request.method !== "GET" && request.method !== "HEAD" && request.body) {
      options.body = request.body;
      options.duplex = "half";
    }
    const response = await upstreamFetch(target, options);
    // Never follow a redirect with credentials or expose an upstream redirect to the client.
    if (response.status >= 300 && response.status < 400) {
      return problem(502, "Unexpected data gateway redirect");
    }
    const headers = copyHeaders(response.headers, responseHeaders, new Headers(noStore));
    const body = request.method === "HEAD" || [204, 205, 304].includes(response.status) ? null : response.body;
    return new Response(body, { status: response.status, headers });
  } catch {
    // In particular, do not replay POST/PATCH/DELETE after a network failure.
    return problem(502, "Data gateway could not reach Supabase");
  }
}
