"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { publicSupabase } from "./publicSupabase";
import { supabase } from "./supabase";
import { canManageFolders, documentFolders, type DocumentSection } from "./documentFolders";

export function useDocumentFolderVisibility(section: DocumentSection, role: string) {
  const [hidden, setHidden] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const lifecycle = useRef(0);
  const request = useRef(0);
  const active = useRef(false);
  const changing = useRef(false);

  const refresh = useCallback(async () => {
    if (!active.current || changing.current) return;
    const generation = lifecycle.current;
    const id = ++request.current;
    try {
      const { data, error } = await publicSupabase.from("portal_hidden_document_folders")
        .select("category").eq("section", section);
      if (!active.current || generation !== lifecycle.current || id !== request.current) return;
      if (error || !Array.isArray(data)) throw error ?? new Error("Invalid response");
      setHidden(data.map(row => row.category).filter((value): value is string => typeof value === "string"));
      setError("");
    } catch {
      if (!active.current || generation !== lifecycle.current || id !== request.current) return;
      setError("Не удалось обновить настройки видимости папок.");
    }
  }, [section]);

  useEffect(() => {
    active.current = true;
    lifecycle.current++;
    const onVisible = () => { if (!document.hidden) void refresh(); };
    const initial = window.setTimeout(() => void refresh(), 0);
    const interval = window.setInterval(onVisible, 30000);
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active.current = false;
      window.clearTimeout(initial);
      window.clearInterval(interval);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  async function change(category: string, isHidden: boolean) {
    if (!active.current || changing.current || hidden === null || !canManageFolders(role) ||
        !documentFolders[section].some(folder => folder.name === category)) return;
    changing.current = true;
    request.current++;
    const generation = lifecycle.current;
    setPending(category);
    setError("");
    setNotice("");
    try {
      const { data, error } = await supabase.rpc("set_portal_document_folder_hidden", {
        p_section: section, p_category: category, p_hidden: isHidden,
      });
      if (error || data !== isHidden) throw error ?? new Error("Invalid response");
      if (active.current && generation === lifecycle.current) {
        setHidden(previous => {
          const values = new Set(previous ?? []);
          if (isHidden) values.add(category); else values.delete(category);
          return [...values];
        });
        setNotice(isHidden ? "Папка скрыта. Документы и файлы сохранены." : "Папка восстановлена.");
      }
    } catch {
      if (active.current && generation === lifecycle.current) {
        setError("Не удалось изменить видимость папки. Проверьте права доступа и подключение.");
      }
    } finally {
      changing.current = false;
      if (active.current && generation === lifecycle.current) setPending(null);
    }
  }
  return { hidden, error, notice, pending, refresh, change };
}
export type DocumentFolderVisibility = ReturnType<typeof useDocumentFolderVisibility>;
