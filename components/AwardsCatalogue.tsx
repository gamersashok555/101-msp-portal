"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import PortalIcon from "./PortalIcon";
import { publicSupabase } from "@/lib/publicSupabase";
import { supabase } from "@/lib/supabase";
import {
  AWARDS_SECTION, AWARD_IMAGES_BUCKET, MAX_AWARD_IMAGE_SIZE, awardCategories,
  awardImageExtension, canDeleteAward, canEditReference, type Award, type AwardCategory,
} from "@/lib/referenceSections";
import styles from "./ReferenceSections.module.css";

type Form = { name: string; category: AwardCategory; description: string; image_path: string | null };
const blankForm: Form = { name: "", category: "medal", description: "", image_path: null };
const bucket = () => supabase.storage.from(AWARD_IMAGES_BUCKET);

function AwardImage({ path, name }: { path: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  return <div className={styles.awardImage}>
    {path && !failed
      // Supabase object paths are validated and uploaded by authorized editors.
      // eslint-disable-next-line @next/next/no-img-element
      ? <img alt={name} loading="lazy" src={publicSupabase.storage.from(AWARD_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl} onError={() => setFailed(true)} />
      : <div className={styles.imagePlaceholder}><PortalIcon name="medal" size={40}/><span>{failed ? "Изображение недоступно" : "Без изображения"}</span></div>}
  </div>;
}

export default function AwardsCatalogue({ role }: { role: string }) {
  const editable = canEditReference(role);
  const [awards, setAwards] = useState<Award[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [category, setCategory] = useState<"all" | AwardCategory>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Award | "new" | null>(null);
  const [form, setForm] = useState<Form>(blankForm);
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Award | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const { data, error } = await publicSupabase.from("portal_awards")
          .select("id,name,category,description,image_path").order("name").abortSignal(controller.signal);
        if (!alive) return;
        if (error || !Array.isArray(data)) throw error ?? new Error("Invalid response");
        setAwards(data as Award[]);
      } catch {
        if (alive) setError("Не удалось загрузить каталог наград. Повторите попытку.");
      } finally { if (alive) setLoading(false); }
    }
    void load();
    return () => { alive = false; controller.abort(); };
  }, [version]);

  useEffect(() => {
    if (editing) formRef.current?.scrollIntoView({ block: "nearest" });
  }, [editing]);

  function open(award: Award | "new") {
    if (!editable || busy) return;
    setEditing(award);
    setForm(award === "new" ? { ...blankForm, category: category === "all" ? "medal" : category } : {
      name: award.name, category: award.category, description: award.description, image_path: award.image_path,
    });
    setFile(null);
    setFormError("");
    setNotice("");
    setDeleteTarget(null);
  }

  async function cleanup(path: string | null) {
    if (!path) return true;
    try {
      const result = await bucket().remove([path]);
      return !result.error;
    } catch { return false; }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || !editing || busy) return;
    const name = form.name.trim(), description = form.description.trim();
    if (!name || !description || name.length > 150 || description.length > 12000) {
      setFormError("Укажите название и описание награды."); return;
    }
    if (file && (!awardImageExtension(file.type) || file.size > MAX_AWARD_IMAGE_SIZE || file.size === 0)) {
      setFormError("Выберите JPG, PNG или WebP размером не более 5 МБ."); return;
    }
    setBusy(true);
    setFormError("");
    let uploaded: string | null = null;
    let committed = false;
    const oldImage = editing === "new" ? null : editing.image_path;
    try {
      let image_path = form.image_path;
      if (file) {
        const path = crypto.randomUUID() + "." + awardImageExtension(file.type);
        const result = await bucket().upload(path, file, { contentType: file.type, upsert: false, cacheControl: "3600" });
        if (result.error) throw new Error("Не удалось загрузить изображение.");
        uploaded = path;
        image_path = path;
      }
      const payload = { name, description, category: form.category, image_path };
      const result = editing === "new"
        ? await supabase.from("portal_awards").insert(payload).select("id").single()
        : await supabase.from("portal_awards").update(payload).eq("id", editing.id).select("id").single();
      if (result.error || !result.data) throw new Error("Не удалось сохранить награду. Проверьте права доступа и подключение.");
      committed = true;
      const removed = oldImage && oldImage !== image_path ? await cleanup(oldImage) : true;
      setEditing(null);
      setFile(null);
      setCategory("all");
      setSearch("");
      setNotice(removed ? "Награда сохранена." : "Награда сохранена, но прежний файл не удалось удалить из хранилища.");
      setVersion(v => v + 1);
    } catch (e) {
      if (uploaded && !committed) await cleanup(uploaded);
      setFormError(e instanceof Error ? e.message : "Не удалось сохранить награду.");
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!canDeleteAward(role) || !deleteTarget || busy) return;
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      const { error, data } = await supabase.from("portal_awards").delete().eq("id", deleteTarget.id).select("id").single();
      if (error || !data) throw new Error("Не удалось удалить награду.");
      const removed = await cleanup(deleteTarget.image_path);
      setDeleteTarget(null);
      setNotice(removed ? "Награда удалена." : "Награда удалена, но изображение не удалось удалить из хранилища.");
      setVersion(v => v + 1);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Не удалось удалить награду.");
    } finally { setBusy(false); }
  }

  const query = search.trim().toLocaleLowerCase("ru-RU");
  const visible = awards.filter(a => (category === "all" || a.category === category) &&
    (!query || a.name.toLocaleLowerCase("ru-RU").includes(query)));

  return <div className={"content " + styles.root}>
    <header className={styles.heading}>
      <div><h1>{AWARDS_SECTION}</h1><p>Каталог наград и знаков отличия RP-сервера.</p></div>
      {editable && <button className={styles.primary} type="button" disabled={busy || loading || !!error} onClick={() => open("new")}>+ Добавить награду</button>}
    </header>
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {editable && editing && <form key={editing === "new" ? "new" : editing.id} className={styles.editor} ref={formRef} onSubmit={save}>
      <h2>{editing === "new" ? "Новая награда" : "Редактирование награды"}</h2>
      <label>Наименование<input required maxLength={150} value={form.name} disabled={busy} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}/></label>
      <label>Категория<select value={form.category} disabled={busy} onChange={e => setForm(f => ({ ...f, category: e.target.value as AwardCategory }))}>
        {awardCategories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select></label>
      <label>Описание и основания для награждения<textarea required rows={7} maxLength={12000} value={form.description} disabled={busy} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}/></label>
      <label>Изображение (JPG, PNG, WebP, до 5 МБ)
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => setFile(e.target.files?.[0] ?? null)}/>
      </label>
      {form.image_path && <div className={styles.existingImage}><AwardImage path={form.image_path} name={form.name} key={form.image_path}/><button type="button" className={styles.secondary} disabled={busy} onClick={() => setForm(f => ({ ...f, image_path: null }))}>Убрать текущее изображение</button></div>}
      {formError && <p className={styles.error} role="alert">{formError}</p>}
      <div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Сохранение…" : "Сохранить"}</button><button type="button" className={styles.secondary} disabled={busy} onClick={() => { setEditing(null); setFormError(""); }}>Отмена</button></div>
    </form>}
    <div className={styles.toolbar}>
      <div className={styles.tabs} role="group" aria-label="Категории наград">
        <button type="button" aria-pressed={category === "all"} onClick={() => setCategory("all")}>Все</button>
        {awardCategories.map(c => <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>{c.tab}</button>)}
      </div>
      <input className={styles.search} type="search" aria-label="Поиск наград" placeholder="Поиск по названию" value={search} onChange={e => setSearch(e.target.value)}/>
    </div>
    {loading ? <p className={styles.empty} role="status">Загрузка наград…</p> : error ? <div className={styles.empty}><p role="alert" className={styles.error}>{error}</p><button className={styles.secondary} onClick={() => setVersion(v => v + 1)}>Повторить</button></div> :
      visible.length ? <div className={styles.awardGrid}>
        {visible.map(a => <article className={styles.award} key={a.id}>
          <AwardImage path={a.image_path} name={a.name} key={a.image_path ?? "none"}/>
          <div className={styles.awardBody}>
            <span className={styles.category}>{awardCategories.find(c => c.id === a.category)?.label}</span>
            <h2>{a.name}</h2>
            <p className={styles.copy}>{a.description}</p>
            {editable && <div className={styles.actions}>
              <button type="button" className={styles.secondary} disabled={busy} onClick={() => open(a)}>Редактировать</button>
              {canDeleteAward(role) && <button type="button" className={styles.danger} disabled={busy} onClick={() => { setDeleteTarget(a); setEditing(null); setFormError(""); }}>Удалить</button>}
            </div>}
            {canDeleteAward(role) && deleteTarget?.id === a.id && <div className={styles.confirm}>
              <p>Удалить награду из каталога?</p>
              {formError && <p className={styles.error} role="alert">{formError}</p>}
              <div className={styles.actions}><button className={styles.danger} disabled={busy} onClick={remove}>{busy ? "Удаление…" : "Подтвердить"}</button><button className={styles.secondary} disabled={busy} onClick={() => setDeleteTarget(null)}>Отмена</button></div>
            </div>}
          </div>
        </article>)}
      </div> : <div className={styles.empty}><PortalIcon name="medal" size={34}/><p>{awards.length ? "Награды не найдены." : "Каталог пока не заполнен."}</p>{!awards.length && editable && <button className={styles.secondary} onClick={() => open("new")} disabled={busy}>Добавить первую награду</button>}</div>}
  </div>;
}
