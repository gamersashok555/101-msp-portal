import { createClient } from "@supabase/supabase-js";
import { fetchWithReadTimeout } from "./networkFetch";

// Separate anonymous client. Never reuse a possibly stale authenticated token
// in the guest UI and never persist a guest auth session.
export const publicSupabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { global: { fetch: fetchWithReadTimeout }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "msp-public-readonly" } }
);
