import { proxySupabaseRequest } from "@/lib/supabaseProxyServer";

async function handler(request: Request) {
  return proxySupabaseRequest(request, {
    enabled: process.env.NEXT_PUBLIC_SUPABASE_PROXY === "true",
    upstream: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publicKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

export { handler as GET, handler as HEAD, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
