"use client";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";

type Lesson = { id:string; lesson_number:string; subject_id:number; lesson_date:string; title:string; lesson_type:string; content:string; notes:string|null; instructor_full_name:string; instructor_rank:string|null; updated_at:string };
type Cadet = { enrollment_id:string; personnel_id:string; full_name:string; rank:string|null; status:string; enrolled_at:string; completed_at:string|null; selected:boolean };
type Evidence = { id:string; evidence_type:"photo"|"video"; file_path:string|null; file_name:string|null; evidence_url:string|null; comment:string|null };
type Data = { lesson:Lesson; subjects:{id:number;name:string}[]; cadets:Cadet[]; evidence:Evidence[] };
type Item = { key:string; id?:string; type:"photo"|"video"; file?:File; url?:string; name?:string; comment:string };
type Props = { lessonId:string; onClose:()=>void; onUpdated:(warning?:string)=>void };
const bucket = "training-evidence";
const mime = ["image/png","image/jpeg","image/webp"];
function message(e:unknown) { return (e as {message?:string})?.message || "Неизвестная ошибка"; }
function today() { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function validUrl(s:string) { try { const u=new URL(s); return u.protocol==="https:" && !u.username && !u.password && !/(^|\.)discord(app)?\.(com|net|gg)$/i.test(u.hostname); } catch { return false; } }
export default function TrainingLessonEdit({lessonId,onClose,onUpdated}:Props) {
 const [data,setData]=useState<Data|null>(null);
 const [draft,setDraft]=useState<Lesson|null>(null);
 const [selected,setSelected]=useState<string[]>([]);
 const [items,setItems]=useState<Item[]>([]);
 const [search,setSearch]=useState("");
 const [error,setError]=useState("");
 const [saving,setSaving]=useState(false);
 useEffect(()=>{ let active=true; (async()=>{try { const {data,error}=await supabase.rpc("get_training_lesson_edit_data",{p_lesson_id:lessonId}); if(error) throw error; if(!active)return; const d=data as Data; setData(d);setDraft(d.lesson);setSelected(d.cadets.filter(c=>c.selected).map(c=>c.enrollment_id));setItems(d.evidence.map(e=>({key:e.id,id:e.id,type:e.evidence_type,url:e.evidence_url||undefined,name:e.file_name||undefined,comment:e.comment||""}))); }catch(e){if(active)setError(message(e));}})(); return ()=>{active=false;}; },[lessonId]);
 function patch<K extends keyof Lesson>(key:K,value:Lesson[K]) {setDraft(d=>d?{...d,[key]:value}:d);}
 function changeItem(key:string, value:Partial<Item>){setItems(old=>old.map(i=>i.key===key?{...i,...value}:i));}
 function addPhotos(files:FileList|null){if(!files)return; const list=Array.from(files); if(items.filter(i=>i.type==="photo").length+list.length>5 || list.some(f=>!mime.includes(f.type)||f.size<1||f.size>10485760)){setError("До пяти фотографий PNG, JPG, WEBP размером до 10 МБ каждая.");return;} setError("");setItems(old=>[...old,...list.map(file=>({key:crypto.randomUUID(),type:"photo" as const,file,name:file.name,comment:""}))]);}
 function eligible(c:Cadet){return !!draft && c.enrolled_at<=draft.lesson_date && (!c.completed_at||c.completed_at>=draft.lesson_date);}
 async function save(e:FormEvent){e.preventDefault();if(!draft||!data||saving)return;setError("");
 if(!draft.lesson_date||draft.lesson_date>today()||!draft.title.trim()||!draft.content.trim()||!selected.length||!items.length||selected.some(id=>!data.cadets.some(c=>c.enrollment_id===id&&eligible(c)))||items.some(i=>i.type==="video"&&!i.id&&!validUrl(i.url||""))){setError("Проверьте обязательные поля, дату, участников и доказательства.");return;}
 if(new Set(data.cadets.filter(c=>selected.includes(c.enrollment_id)).map(c=>c.personnel_id)).size!==selected.length){setError("Нельзя выбрать две записи обучения одного курсанта.");return;}
 setSaving(true);const uploaded:string[]=[];let committed=false;let warning="";
 try {const {data:auth,error:authError}=await supabase.auth.getUser();if(authError)throw authError;if(!auth.user)throw new Error("Необходима авторизация");
 const payload:Record<string,string>[]=[];
 for(const i of items){if(i.id){payload.push({id:i.id,comment:i.comment.trim()});continue;}if(i.type==="video"){payload.push({type:"video",url:(i.url||"").trim(),comment:i.comment.trim()});continue;}if(!i.file)throw new Error("Фотография не выбрана");const ext=i.file.type==="image/png"?"png":i.file.type==="image/webp"?"webp":"jpg";const path=`${auth.user.id}/${crypto.randomUUID()}.${ext}`;const {error}=await supabase.storage.from(bucket).upload(path,i.file,{contentType:i.file.type,upsert:false});if(error)throw error;uploaded.push(path);payload.push({type:"photo",file_path:path,file_name:i.file.name,comment:i.comment.trim()});}
 const {error}=await supabase.rpc("update_training_lesson",{p_lesson_id:lessonId,p_subject_id:draft.subject_id,p_lesson_date:draft.lesson_date,p_title:draft.title.trim(),p_lesson_type:draft.lesson_type,p_content:draft.content.trim(),p_enrollment_ids:selected,p_evidence:payload,p_expected_updated_at:data.lesson.updated_at,p_notes:draft.notes?.trim()||null});if(error)throw error;committed=true;
 const removed=data.evidence.filter(ev=>ev.file_path&&!items.some(i=>i.id===ev.id));
 // Instructors may only remove files in their own storage prefix.
 const paths=removed.filter(ev=>ev.file_path&&(ev.file_path.startsWith(auth.user!.id+"/")||["admin","officer"].includes((data as Data & {role?:string}).role||""))).map(ev=>ev.file_path!);
 if(paths.length!==removed.length)warning="Некоторые старые фотографии требуют очистки командованием.";
 if(paths.length){try{const {error}=await supabase.storage.from(bucket).remove(paths);if(error)throw error;}catch{warning="Изменения сохранены, но старые фотографии требуют очистки Storage.";}}
 }catch(e){let text=message(e); // Do not remove uploads after ambiguous RPC/network failure: the transaction may have committed.
 if(uploaded.length)text+=". Загруженные файлы могут требовать очистки; обновите журнал перед повторной попыткой.";setError(text);
 }finally{setSaving(false);}if(committed)onUpdated(warning||undefined);
 }
 return <div className="journal-form-overlay"><div className="journal-form-modal" role="dialog" aria-modal="true" aria-label="Редактирование занятия"><div className="journal-form-header"><div><h2>Редактирование занятия</h2><p>{draft?.lesson_number}</p></div><button className="journal-close-button" disabled={saving} onClick={onClose} aria-label="Закрыть">×</button></div>{error&&<div className="journal-error">{error}</div>}{!draft||!data?(!error&&<div className="journal-empty">Загрузка...</div>):<form className="journal-registration-form" onSubmit={save}><fieldset disabled={saving}>
 <div className="journal-author-panel"><small>Первоначальный инструктор</small><strong>{draft.instructor_rank} {draft.instructor_full_name}</strong></div>
 <div className="journal-form-grid"><label>Дата *<input type="date" required max={today()} value={draft.lesson_date} onChange={e=>patch("lesson_date",e.target.value)}/></label><label>Дисциплина *<select value={draft.subject_id} onChange={e=>patch("subject_id",Number(e.target.value))}>{data.subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
 <label>Тема *<input required maxLength={300} value={draft.title} onChange={e=>patch("title",e.target.value)}/></label><label>Вид занятия *<select value={draft.lesson_type} onChange={e=>patch("lesson_type",e.target.value)}>{["Теоретическое","Практическое","Комбинированное"].map(t=><option key={t}>{t}</option>)}</select></label>
 <section className="journal-form-section"><h3>Участники *</h3><input placeholder="Поиск курсанта" value={search} onChange={e=>setSearch(e.target.value)}/><div className="journal-cadet-list">{data.cadets.filter(c=>selected.includes(c.enrollment_id)||c.full_name.toLowerCase().includes(search.toLowerCase())).map(c=><label className="journal-cadet-option" key={c.enrollment_id}><input type="checkbox" checked={selected.includes(c.enrollment_id)} disabled={!eligible(c)&&!selected.includes(c.enrollment_id)} onChange={()=>setSelected(old=>old.includes(c.enrollment_id)?old.filter(id=>id!==c.enrollment_id):[...old,c.enrollment_id])}/><div><strong>{c.full_name}</strong><small>{c.rank} · {c.status}{!eligible(c)?" · Недоступен на эту дату":""}</small></div></label>)}</div><small>Выбрано: {selected.length}</small></section>
 <label>Содержание *<textarea required rows={5} maxLength={10000} value={draft.content} onChange={e=>patch("content",e.target.value)}/></label>
 <section className="journal-form-section"><h3>Доказательства *</h3><p className="journal-muted">Сохранённые файлы не нужно загружать повторно. Для замены ссылки удалите старую и добавьте новую.</p>{items.map(i=><div className="journal-evidence-item" key={i.key}><div className="journal-evidence-top"><strong>{i.type==="photo"?i.name||"Фотография":"Видеозапись"}{i.id?" · Сохранено":" · Новое"}</strong><button type="button" className="journal-remove-button" onClick={()=>setItems(old=>old.filter(x=>x.key!==i.key))}>Удалить</button></div>{i.type==="video"&&(i.id?<small style={{overflowWrap:"anywhere"}}>{i.url}</small>:<input type="url" required placeholder="https://..." value={i.url||""} onChange={e=>changeItem(i.key,{url:e.target.value})}/>)}<input placeholder="Пояснение" maxLength={2000} value={i.comment} onChange={e=>changeItem(i.key,{comment:e.target.value})}/></div>)}<label className="journal-upload-zone">Добавить фотографии<input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={items.filter(i=>i.type==="photo").length>=5} onChange={e=>{addPhotos(e.target.files);e.target.value="";}}/></label><button type="button" className="journal-secondary-button" disabled={items.filter(i=>i.type==="video").length>=5} onClick={()=>setItems(old=>[...old,{key:crypto.randomUUID(),type:"video",url:"",comment:""}])}>+ Добавить видеозапись</button></section>
 <label>Примечания<textarea rows={3} maxLength={5000} value={draft.notes||""} onChange={e=>patch("notes",e.target.value)}/></label><div className="journal-form-actions"><button type="button" className="journal-secondary-button" onClick={onClose}>Отмена</button><button type="submit" className="journal-primary-button">{saving?"Сохранение...":"Сохранить изменения"}</button></div></fieldset></form>}</div></div>;
}
