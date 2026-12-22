"use client";
import { useEffect, useState } from "react";
import { publicSupabase } from "./publicSupabase";
import { newBadgeDuration } from "./referenceSections";

export function useReferenceNew() {
  const [isNew, setIsNew] = useState(false);
  useEffect(() => {
    let alive = true;
    let pending = false;
    let expire: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      if (!alive || pending) return;
      pending = true;
      const start = performance.now();
      try {
        const { data, error } = await publicSupabase.rpc("get_portal_reference_new_ms", undefined, { get: true });
        if (!alive || error) return;
        const remaining = Math.max(0, newBadgeDuration(data) - (performance.now() - start));
        clearTimeout(expire);
        setIsNew(remaining > 0);
        if (remaining > 0) expire = setTimeout(() => setIsNew(false), remaining);
      } catch {
        // The badge is optional; a network failure must not block navigation.
      } finally { pending = false; }
    }
    const visible = () => { if (!document.hidden) void refresh(); };
    void refresh();
    const interval = setInterval(visible, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", visible);
    return () => {
      alive = false;
      clearTimeout(expire);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", visible);
    };
  }, []);
  return isNew;
}
