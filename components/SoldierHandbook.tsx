"use client";

import { useEffect, useState, type FormEvent } from "react";
import PortalIcon from "./PortalIcon";
import { publicSupabase } from "@/lib/publicSupabase";
import { supabase } from "@/lib/supabase";
import {
  HANDBOOK_SECTION, rankGroups, serviceTopics, handbookFields, handbookText,
  canEditReference, groupHandbookPositions, type HandbookText, type Topic, type HandbookPosition,
} from "@/lib/referenceSections";
import styles from "./ReferenceSections.module.css";

const tabs = [
  { id: "ranks", title: "Звания", icon: "ranks" },
  { id: "positions", title: "Должности", icon: "shield" },
  { id: "service", title: "Порядок службы", icon: "book" },
] as const;
type Tab = typeof tabs[number]["id"];
type Entry = { id: string; title: string; text: HandbookText; positionId?: number; topicKey?: string };
type Group = { id: string; title?: string; entries: Entry[] };

function EntryEditor({ entry, service, onCancel, onSaved }: { entry: Entry; service: boolean; onCancel: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(entry.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const payload = {
      overview: form.overview.trim(), duties: form.duties.trim(),
      powers: form.powers.trim(), subordination: form.subordination.trim(),
    };
    try {
      const result = entry.positionId !== undefined
        ? await supabase.from("portal_handbook_position_notes").upsert({ position_id: entry.positionId, ...payload }, { onConflict: "position_id" }).select("position_id").single()
        : await supabase.from("portal_handbook_topics").update(payload).eq("topic_key", entry.topicKey!).select("topic_key").single();
      if (result.error || !result.data) throw new Error("Не удалось сохранить запись. Проверьте права доступа и наличие должности в ОШС.");
      onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : "Не удалось сохранить запись."); }
    finally { setBusy(false); }
  }

  return <form className={styles.entryEditor} onSubmit={save}>
    {(service ? handbookFields.slice(0, 1) : handbookFields).map(field => <label key={field.id}>
      {service ? "Содержание" : field.label}
      <textarea rows={5} value={form[field.id]} maxLength={12000} disabled={busy} onChange={e => setForm(f => ({ ...f, [field.id]: e.target.value }))}/>
    </label>)}
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Сохранение…" : "Сохранить"}</button><button type="button" className={styles.secondary} disabled={busy} onClick={onCancel}>Отмена</button></div>
  </form>;
}

export default function SoldierHandbook({ role }: { role: string }) {
  const editable = canEditReference(role);
  const [tab, setTab] = useState<Tab>("ranks");
  const [topics, setTopics] = useState<Topic[]>([]);
  const [positions, setPositions] = useState<HandbookPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const result = tab === "positions"
          ? await publicSupabase.rpc("get_public_handbook_positions", undefined, { get: true }).abortSignal(controller.signal)
          : await publicSupabase.from("portal_handbook_topics").select("topic_key,overview,duties,powers,subordination").abortSignal(controller.signal);
        if (!alive) return;
        if (result.error || !Array.isArray(result.data)) throw result.error ?? new Error("Invalid response");
        if (tab === "positions") setPositions(result.data as HandbookPosition[]);
        else setTopics(result.data as Topic[]);
      } catch { if (alive) setError("Не удалось загрузить справочник. Повторите попытку."); }
      finally { if (alive) setLoading(false); }
    }
    void load();
    return () => { alive = false; controller.abort(); };
  }, [tab, version]);

  function switchTab(next: Tab) {
    if (next === tab) return;
    setTab(next);
    setLoading(true);
    setExpanded(null);
    setEditing(null);
    setSearch("");
    setNotice("");
  }

  const grouped: Group[] = tab === "positions"
    ? groupHandbookPositions(positions).map(g => ({
        id: "unit-" + g.id, title: g.title,
        entries: g.positions.map(p => ({ id: "position-" + p.position_id, title: p.position_name, positionId: p.position_id, text: handbookText(p) })),
      }))
    : [{
        id: tab,
        entries: (tab === "ranks" ? rankGroups : serviceTopics).map(t => ({
          id: t.id, title: t.title, topicKey: t.id, text: handbookText(topics.find(s => s.topic_key === t.id)),
        })),
      }];
  const q = search.trim().toLocaleLowerCase("ru-RU");
  const visible = grouped.map(g => ({ ...g, entries: g.entries.filter(e =>
    !q || (g.title ?? "").toLocaleLowerCase("ru-RU").includes(q) || e.title.toLocaleLowerCase("ru-RU").includes(q))
  })).filter(g => g.entries.length > 0);

  return <div className={"content " + styles.root}>
    <header className={styles.heading}><div><h1>{HANDBOOK_SECTION}</h1><p>Обязанности, полномочия и порядок прохождения службы в 101-м МСП.</p></div></header>
    <div className={styles.toolbar}>
      <div className={styles.tabs} role="group" aria-label="Разделы справочника">
        {tabs.map(t => <button key={t.id} type="button" aria-pressed={tab === t.id} disabled={editing !== null} onClick={() => switchTab(t.id)}>{t.title}</button>)}
      </div>
      <input className={styles.search} type="search" placeholder="Поиск по названию" aria-label="Поиск в справочнике" disabled={editing !== null} value={search} onChange={e => setSearch(e.target.value)}/>
    </div>
    {tab === "positions" && <div className={styles.positionInfo}><PortalIcon name="network" size={20}/><span>Должности автоматически загружаются из действующей ОШС полка.</span></div>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {loading ? <p className={styles.empty} role="status">Загрузка справочника…</p> : error ? <div className={styles.empty}><p className={styles.error} role="alert">{error}</p><button type="button" className={styles.secondary} onClick={() => setVersion(v => v + 1)}>Повторить</button></div> :
      visible.length ? <div className={styles.groups}>{visible.map(group => <section key={group.id} className={styles.group}>
        {group.title && <h2 className={styles.groupTitle}>{group.title}</h2>}
        {group.entries.map(entry => {
          const open = expanded === entry.id;
          const fields = tab === "service" ? handbookFields.slice(0, 1) : handbookFields;
          const filled = fields.some(f => entry.text[f.id].trim());
          return <article className={styles.entry} key={entry.id}>
            <button type="button" className={styles.entryToggle} aria-expanded={open} aria-controls={"handbook-" + entry.id} disabled={editing !== null} onClick={() => { setExpanded(open ? null : entry.id); setNotice(""); }}>
              <span className={styles.entryIcon}><PortalIcon name={tabs.find(t => t.id === tab)!.icon} size={22}/></span>
              <strong>{entry.title}</strong>
              <span className={styles.chevron} aria-hidden="true">{open ? "−" : "+"}</span>
            </button>
            {open && <div className={styles.entryBody} id={"handbook-" + entry.id}>
              {editable && editing === entry.id ? <EntryEditor entry={entry} service={tab === "service"} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); setNotice("Изменения сохранены."); setVersion(v => v + 1); }}/> :
                <>
                  {filled ? fields.filter(f => entry.text[f.id].trim()).map(field => <section key={field.id} className={styles.textBlock}>
                    {tab !== "service" && <h3>{field.label}</h3>}
                    <p className={styles.copy}>{entry.text[field.id]}</p>
                  </section>) : <p className={styles.muted}>Информация пока не добавлена.</p>}
                  {editable && <button type="button" className={styles.secondary} onClick={() => { setEditing(entry.id); setNotice(""); }}>Редактировать</button>}
                </>}
            </div>}
          </article>;
        })}
      </section>)}</div> : <div className={styles.empty}><PortalIcon name="book" size={34}/><p>{q ? "Ничего не найдено." : "В действующей ОШС пока нет должностей."}</p></div>}
  </div>;
}
