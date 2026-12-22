"use client";

import { useEffect, useState, type FormEvent } from "react";
import PortalIcon from "./PortalIcon";
import { publicSupabase } from "@/lib/publicSupabase";
import { supabase } from "@/lib/supabase";
import {
  HANDBOOK_SECTION, rankGroups, serviceTopics, handbookFields, handbookText,
  canEditReference, groupHandbookPositions, handbookTopicRows, splitHandbookGroups, type HandbookText, type Topic, type HandbookPosition,
} from "@/lib/referenceSections";
import styles from "./ReferenceSections.module.css";

const tabs = [
  { id: "ranks", title: "Звания", icon: "ranks" },
  { id: "positions", title: "Должности", icon: "shield" },
  { id: "service", title: "Порядок службы", icon: "book" },
] as const;
type Tab = typeof tabs[number]["id"];
type Entry = { id: string; title: string; text: HandbookText; hidden: boolean; positionId?: number; topicKey?: string };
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
  const [confirmHide, setConfirmHide] = useState<string | null>(null);
  const [visibilityBusy, setVisibilityBusy] = useState(false);
  const [visibilityError, setVisibilityError] = useState("");
  const locked = editing !== null || visibilityBusy;

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const client = editable ? supabase : publicSupabase;
        const result = tab === "positions"
          ? await client.rpc(editable ? "get_managed_handbook_positions" : "get_public_handbook_positions", undefined, { get: true }).abortSignal(controller.signal)
          : await client.from("portal_handbook_topics").select("topic_key,overview,duties,powers,subordination,is_hidden").abortSignal(controller.signal);
        if (!alive) return;
        if (result.error || !Array.isArray(result.data)) throw result.error ?? new Error("Invalid response");
        if (tab === "positions") setPositions(result.data as HandbookPosition[]);
        else setTopics(result.data as Topic[]);
      } catch { if (alive) setError("Не удалось загрузить справочник. Повторите попытку."); }
      finally { if (alive) setLoading(false); }
    }
    void load();
    return () => { alive = false; controller.abort(); };
  }, [tab, version, editable]);

  function switchTab(next: Tab) {
    if (next === tab || locked) return;
    setTab(next);
    setLoading(true);
    setExpanded(null);
    setEditing(null);
    setSearch("");
    setNotice("");
    setConfirmHide(null);
    setVisibilityError("");
  }

  async function changeVisibility(entry: Entry, hidden: boolean) {
    if (!editable || locked) return;
    if (hidden && confirmHide !== entry.id) return;
    setVisibilityBusy(true);
    setVisibilityError("");
    setNotice("");
    try {
      const result = await supabase.rpc("set_portal_handbook_entry_hidden", {
        p_topic_key: entry.topicKey ?? null,
        p_position_id: entry.positionId ?? null,
        p_hidden: hidden,
      });
      if (result.error || result.data !== hidden) throw new Error("Не удалось изменить видимость карточки. Проверьте права доступа и повторите попытку.");
      if (entry.positionId !== undefined) {
        setPositions(rows => rows.map(row => row.position_id === entry.positionId ? { ...row, is_hidden: hidden } : row));
      } else {
        setTopics(rows => rows.map(row => row.topic_key === entry.topicKey ? { ...row, is_hidden: hidden } : row));
      }
      setConfirmHide(null);
      setExpanded(null);
      setNotice(hidden ? "Карточка скрыта из справочника. Описание сохранено." : "Карточка восстановлена.");
    } catch (e) {
      setVisibilityError(e instanceof Error ? e.message : "Не удалось изменить видимость карточки.");
    } finally { setVisibilityBusy(false); }
  }

  const grouped: Group[] = tab === "positions"
    ? groupHandbookPositions(positions).map(g => ({
        id: "unit-" + g.id, title: g.title,
        entries: g.positions.map(p => ({ id: "position-" + p.position_id, title: p.position_name, positionId: p.position_id, text: handbookText(p), hidden: p.is_hidden === true })),
      }))
    : [{
        id: tab,
        entries: handbookTopicRows(tab === "ranks" ? rankGroups : serviceTopics, topics).map(({ topic, row }) => ({
          id: topic.id, title: topic.title, topicKey: topic.id, text: handbookText(row), hidden: row.is_hidden === true,
        })),
      }];
  const q = search.trim().toLocaleLowerCase("ru-RU");
  const matches = (groups: Group[]) => groups.map(g => ({ ...g, entries: g.entries.filter(e =>
    !q || (g.title ?? "").toLocaleLowerCase("ru-RU").includes(q) || e.title.toLocaleLowerCase("ru-RU").includes(q))
  })).filter(g => g.entries.length > 0);
  const partition = splitHandbookGroups(grouped);
  const visible = matches(partition.visible);
  const hiddenGroups = matches(partition.hidden);
  const hiddenCount = partition.hidden.reduce((sum, group) => sum + group.entries.length, 0);

  return <div className={"content " + styles.root}>
    <header className={styles.heading}><div><h1>{HANDBOOK_SECTION}</h1><p>Обязанности, полномочия и порядок прохождения службы в 101-м МСП.</p></div></header>
    <div className={styles.toolbar}>
      <div className={styles.tabs} role="group" aria-label="Разделы справочника">
        {tabs.map(t => <button key={t.id} type="button" aria-pressed={tab === t.id} disabled={locked} onClick={() => switchTab(t.id)}>{t.title}</button>)}
      </div>
      <input className={styles.search} type="search" placeholder="Поиск по названию" aria-label="Поиск в справочнике" disabled={locked} value={search} onChange={e => { setSearch(e.target.value); setConfirmHide(null); }}/>
    </div>
    {tab === "positions" && <div className={styles.positionInfo}><PortalIcon name="network" size={20}/><span>Должности автоматически загружаются из действующей ОШС полка.</span></div>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {visibilityError && <p className={styles.error} role="alert">{visibilityError}</p>}
    {loading ? <p className={styles.empty} role="status">Загрузка справочника…</p> : error ? <div className={styles.empty}><p className={styles.error} role="alert">{error}</p><button type="button" className={styles.secondary} onClick={() => setVersion(v => v + 1)}>Повторить</button></div> :
      <>{visible.length ? <div className={styles.groups}>{visible.map(group => <section key={group.id} className={styles.group}>
        {group.title && <h2 className={styles.groupTitle}>{group.title}</h2>}
        {group.entries.map(entry => {
          const open = expanded === entry.id;
          const fields = tab === "service" ? handbookFields.slice(0, 1) : handbookFields;
          const filled = fields.some(f => entry.text[f.id].trim());
          return <article className={styles.entry} key={entry.id}>
            <div className={styles.entryHeader}><button type="button" className={styles.entryToggle} aria-expanded={open} aria-controls={"handbook-" + entry.id} disabled={locked} onClick={() => { setExpanded(open ? null : entry.id); setConfirmHide(null); setNotice(""); }}>
              <span className={styles.entryIcon}><PortalIcon name={tabs.find(t => t.id === tab)!.icon} size={22}/></span>
              <strong>{entry.title}</strong>
              <span className={styles.chevron} aria-hidden="true">{open ? "−" : "+"}</span>
            </button>
              {editable && <button type="button" className={styles.visibilityButton} disabled={locked} aria-label={"Скрыть карточку: " + entry.title} title="Скрыть из справочника" onClick={() => { setConfirmHide(entry.id); setVisibilityError(""); setNotice(""); }}>
                <PortalIcon name="eye-off" size={20}/>
              </button>}
            </div>
            {editable && confirmHide === entry.id && <div className={styles.hideConfirm}>
              <p>Скрыть карточку «{entry.title}»? Описание и ОШС сохранятся. Карточку можно восстановить.</p>
              <div className={styles.actions}>
                <button type="button" className={styles.danger} disabled={visibilityBusy} onClick={() => void changeVisibility(entry, true)}>{visibilityBusy ? "Сохранение…" : "Скрыть"}</button>
                <button type="button" className={styles.secondary} disabled={visibilityBusy} onClick={() => setConfirmHide(null)}>Отмена</button>
              </div>
            </div>}
            {open && <div className={styles.entryBody} id={"handbook-" + entry.id}>
              {editable && editing === entry.id ? <EntryEditor entry={entry} service={tab === "service"} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); setNotice("Изменения сохранены."); setVersion(v => v + 1); }}/> :
                <>
                  {filled ? fields.filter(f => entry.text[f.id].trim()).map(field => <section key={field.id} className={styles.textBlock}>
                    {tab !== "service" && <h3>{field.label}</h3>}
                    <p className={styles.copy}>{entry.text[field.id]}</p>
                  </section>) : <p className={styles.muted}>Информация пока не добавлена.</p>}
                  {editable && <button type="button" className={styles.secondary} disabled={visibilityBusy || confirmHide !== null} onClick={() => { setEditing(entry.id); setNotice(""); }}>Редактировать</button>}
                </>}
            </div>}
          </article>;
        })}
      </section>)}</div> : <div className={styles.empty}><PortalIcon name="book" size={34}/><p>{q ? "Ничего не найдено." : "Нет доступных карточек в этом разделе."}</p></div>}
      {editable && hiddenCount > 0 && <details className={styles.hiddenPanel}>
        <summary><PortalIcon name="eye-off" size={18}/><strong>Скрытые карточки ({hiddenCount})</strong></summary>
        <p className={styles.muted}>Эти записи не видны посетителям и инструкторам. Восстановление вернёт их в справочник.</p>
        {hiddenGroups.length ? hiddenGroups.map(group => <section key={group.id} className={styles.group}>
          {group.title && <h3 className={styles.groupTitle}>{group.title}</h3>}
          {group.entries.map(entry => <div key={entry.id} className={styles.hiddenRow}>
            <strong>{entry.title}</strong>
            <button type="button" className={styles.secondary} disabled={locked || confirmHide !== null} aria-label={"Восстановить карточку: " + entry.title} onClick={() => void changeVisibility(entry, false)}><PortalIcon name="restore" size={18}/> Восстановить</button>
          </div>)}
        </section>) : <p className={styles.muted}>Среди скрытых карточек ничего не найдено.</p>}
      </details>}</>}
  </div>;
}
