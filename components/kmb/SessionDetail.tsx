"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  activePersonnel, allCadets, cadetLabels, displayDate, errorText, gameSchedule, kmbRpc,
  normalizedName, scheduledTimestamp, sessionLabels, type Cadet, type Evidence, type EvidenceDraft,
  type Participant, type Person, type Session, type SessionDetail as Detail, type Subject
} from "@/lib/kmb";
import { Badge, CadetChecklist, Empty, Feedback, Field, Modal, ResponsibleSelect, useResponsibles } from "./Common";
import s from "./Kmb.module.css";

type Mutate = (name:string,args:Record<string,unknown>,message?:string)=>Promise<boolean>;
const fileExt:Record<string,string>={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"};
const toDraft=(e:Evidence):EvidenceDraft=>({id:e.id,type:e.type,file_path:e.file_path||undefined,file_name:e.file_name||undefined,url:e.url||undefined,comment:e.comment||"",localKey:e.id});

function EvidenceCard({item}:{item:EvidenceDraft}) {
  const [preview,setPreview]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false);
  async function load(){if(!item.file_path)return;setLoading(true);setError("");try{const {data,error}=await supabase.storage.from("kmb-evidence").createSignedUrl(item.file_path,120);if(error||!data?.signedUrl)throw error||new Error("Не удалось получить ссылку");setPreview(data.signedUrl);}catch(e){setError(errorText(e));}finally{setLoading(false);}}
  const safeUrl=item.url&&/^https:\/\//i.test(item.url)?item.url:undefined;
  return <div className={s.files}><span className={s.fileName}>{item.type==="photo"?item.file_name||"Фотография":safeUrl?<a className={s.external} href={safeUrl} rel="noreferrer noopener" target="_blank">Видеозапись ↗</a>:"Ссылка недоступна"}</span>
    {item.type==="photo"&&<><div className={s.actions}><button type="button" className={s.secondary} disabled={loading} onClick={()=>void load()}>{loading?"Открытие…":preview?"Обновить предпросмотр":"Предпросмотр"}</button>{preview&&<button type="button" className={s.secondary} onClick={()=>setPreview("")}>Скрыть</button>}</div>{preview&&<img alt={item.file_name||"Доказательство"} src={preview} className={s.preview} onError={()=>setError("Ссылка истекла или файл недоступен. Обновите предпросмотр.")}/>}</>}
    <Feedback error={error}/></div>;
}

function EvidenceEditor({session,subject,busy,allowEmpty,onDirty,save}:{
  session:Session;subject:Subject;busy:boolean;allowEmpty:boolean;onDirty:(dirty:boolean)=>void;save:(items:EvidenceDraft[])=>Promise<boolean>;
}) {
  const [draft,setDraft]=useState<EvidenceDraft[]>(()=>subject.evidence.map(toDraft)),[url,setUrl]=useState(""),[uploading,setUploading]=useState(false),[error,setError]=useState(""),[dirty,setDirty]=useState(false),[saving,setSaving]=useState(false),[saved,setSaved]=useState(false);
  const savingRef=useRef(false);
  const timeout=useRef<ReturnType<typeof setTimeout>|null>(null);
  const latestSave=useRef(save);
  useEffect(()=>{latestSave.current=save;},[save]);
  useEffect(()=>{onDirty(dirty||uploading||saving||!!url.trim());},[dirty,uploading,saving,url,onDirty]);
  useEffect(()=>()=>{onDirty(false);if(timeout.current)clearTimeout(timeout.current);},[onDirty]);
  function change(items:EvidenceDraft[]){setDraft(items);setDirty(true);setSaved(false);setError("");}
  const submit=useCallback(async(items:EvidenceDraft[])=>{
    if(savingRef.current||(!allowEmpty&&items.length===0))return;
    savingRef.current=true;setSaving(true);setError("");
    try {const ok=await latestSave.current(items);if(ok){setDirty(false);setSaved(true);}else{setError("Не удалось сохранить материалы. Проверьте сообщение выше и повторите сохранение.");}}
    finally{savingRef.current=false;setSaving(false);}
  },[allowEmpty]);
  useEffect(()=>{if(!dirty||busy||uploading||saving||error||url.trim()||(!allowEmpty&&!draft.length))return;
    timeout.current=setTimeout(()=>void submit(draft),950);
    return()=>{if(timeout.current)clearTimeout(timeout.current);};
  },[draft,dirty,busy,uploading,saving,error,url,allowEmpty,submit]);
  async function upload(files:FileList|null){if(!files||busy||uploading||saving)return;const arr=Array.from(files);
    if(arr.length+draft.length>10){setError("Допустимо не более 10 материалов на этап.");return;}
    if(arr.some(f=>!fileExt[f.type]||f.size<1||f.size>10485760)){setError("Выберите PNG, JPEG или WebP размером до 10 МБ.");return;}
    setUploading(true);setError("");const next=[...draft];
    try{
      const {data,error}=await supabase.auth.getSession();if(error||!data.session)throw new Error("Сессия истекла. Войдите снова.");
      for(const file of arr){const path=`${session.id}/${subject.id}/${data.session.user.id}/${crypto.randomUUID()}.${fileExt[file.type]}`;
        const {error}=await supabase.storage.from("kmb-evidence").upload(path,file,{contentType:file.type,upsert:false});if(error)throw error;
        next.push({type:"photo",file_path:path,file_name:file.name.slice(0,255)||"photo",localKey:path,comment:""});
      }
    }catch(e){setError(errorText(e));}
    finally{if(next.length!==draft.length){setDraft(next);setDirty(true);setSaved(false);}setUploading(false);}
  }
  function addVideo(){const link=url.trim();if(draft.length>=10){setError("Допустимо не более 10 материалов.");return;}try{const parsed=new URL(link);if(parsed.protocol!=="https:"||parsed.username||parsed.password||link.length>2048)throw new Error();}catch{setError("Укажите действительную HTTPS-ссылку на видео.");return;}change([...draft,{type:"video",url:link,comment:"",localKey:crypto.randomUUID()}]);setUrl("");}
  const disabled=busy||uploading||saving;
  return <div className={s.form}>
    <div className={s.footer}><strong>Материалы этапа</strong><span className={s.count}>{draft.length}/10</span></div>
    {draft.map(item=><div className={s.file} key={item.localKey}><EvidenceCard item={item}/><Field label="Комментарий"><textarea rows={2} maxLength={2000} value={item.comment} disabled={disabled} onChange={e=>change(draft.map(v=>v.localKey===item.localKey?{...v,comment:e.target.value}:v))}/></Field><button className={s.danger} type="button" disabled={disabled||(!allowEmpty&&draft.length===1)} onClick={()=>change(draft.filter(v=>v.localKey!==item.localKey))}>Снять материал</button></div>)}
    <Field label="Фотографии (PNG, JPEG, WebP · до 10 МБ)"><input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={disabled||draft.length>=10} onChange={e=>{void upload(e.target.files);e.target.value="";}}/></Field>
    <Field label="Ссылка на видеозапись"><input type="url" maxLength={2048} placeholder="https://…" value={url} onChange={e=>setUrl(e.target.value)} disabled={disabled}/></Field>
    <button className={s.secondary} type="button" onClick={addVideo} disabled={disabled||!url.trim()||draft.length>=10}>Добавить ссылку</button>
    <Feedback error={error}/>
    <div className={s.footer}><span className={saved?s.saved:s.muted}>{uploading?"Загрузка фотографий…":saving?"Автосохранение…":dirty?"Есть несохранённые изменения":saved?"Материалы сохранены":"Материалы сохраняются автоматически"}</span>
      <button className={s.primary} type="button" disabled={disabled||!dirty||!!url.trim()||(!allowEmpty&&!draft.length)} onClick={()=>{if(timeout.current)clearTimeout(timeout.current);void submit(draft);}}>Сохранить сейчас</button></div>
  </div>;
}

function ResultEditor({participant,busy,onSave,onDirty}:{participant:Participant;busy:boolean;onSave:(passed:boolean,reason:string,notes:string)=>Promise<boolean>;onDirty:(id:string,dirty:boolean)=>void}) {
  const [result,setResult]=useState<"passed"|"failed"|"">(participant.result||""),[reason,setReason]=useState(participant.failure_reason||""),[notes,setNotes]=useState(participant.result_notes||"");
  const dirty=result!==(participant.result||"")||reason!==(participant.failure_reason||"")||notes!==(participant.result_notes||"");
  useEffect(()=>{onDirty(participant.id,dirty);},[participant.id,dirty,onDirty]);
  useEffect(()=>()=>onDirty(participant.id,false),[participant.id,onDirty]);
  return <form className={s.form} onSubmit={e=>{e.preventDefault();if(result)void onSave(result==="passed",result==="failed"?reason:"",notes);}}>
    <Field label="Индивидуальный результат"><select value={result} onChange={e=>setResult(e.target.value as "passed"|"failed"|"")} required disabled={busy}><option value="">Не оценён</option><option value="passed">Прошёл КМБ</option><option value="failed">Не прошёл КМБ</option></select></Field>
    {result==="failed"&&<Field label="Причина отрицательного результата"><textarea required maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)} disabled={busy}/></Field>}
    <Field label="Примечание к результату"><textarea rows={2} maxLength={5000} value={notes} onChange={e=>setNotes(e.target.value)} disabled={busy}/></Field>
    <button className={s.primary} type="submit" disabled={busy||!result||(result==="failed"&&!reason.trim())||!dirty}>{participant.result?"Сохранить изменения":"Зафиксировать результат"}</button>
  </form>;
}

function SessionParams({session,busy,onSave,onDirty}:{session:Session;busy:boolean;onSave:(date:string,time:string,notes:string)=>Promise<boolean>;onDirty:(value:boolean)=>void}) {
  const initial=gameSchedule(new Date(session.scheduled_at));
  const [date,setDate]=useState(initial.date),[time,setTime]=useState(initial.time),[notes,setNotes]=useState(session.notes||"");
  const [saving,setSaving]=useState(false),[error,setError]=useState("");
  const ref=useRef(onSave);useEffect(()=>{ref.current=onSave;},[onSave]);
  const dirty=date!==initial.date||time!==initial.time||notes!==(session.notes||"");
  useEffect(()=>{onDirty(dirty||saving);},[dirty,saving,onDirty]);
  useEffect(()=>()=>onDirty(false),[onDirty]);
  const save=useCallback(async()=>{if(!date||!time)return;setSaving(true);setError("");try{if(!await ref.current(date,time,notes))setError("Автосохранение не выполнено. Обновите данные или повторите сохранение.");}catch(e){setError(errorText(e));}finally{setSaving(false);}},[date,time,notes]);
  useEffect(()=>{if(!dirty||busy||saving||error||!date||!time)return;const timer=setTimeout(()=>void save(),1050);return()=>clearTimeout(timer);},[dirty,busy,saving,error,date,time,save]);
  return <div className={s.form}><div className={s.grid}><Field label="Игровая дата"><input type="date" min="1987-01-01" max="1987-12-31" required value={date} onChange={e=>{setDate(e.target.value);setError("");}} disabled={busy||saving}/></Field><Field label="Время (Москва)"><input type="time" required value={time} onChange={e=>{setTime(e.target.value);setError("");}} disabled={busy||saving}/></Field></div><Field label="Примечание"><textarea value={notes} maxLength={5000} onChange={e=>{setNotes(e.target.value);setError("");}} disabled={busy||saving}/></Field><Feedback error={error}/><div className={s.footer}><span className={s.muted}>{saving?"Автосохранение…":dirty?"Изменения ожидают сохранения":"Параметры сохранены"}</span><button className={s.secondary} onClick={()=>void save()} disabled={busy||saving||!dirty||!date||!time}>Сохранить</button></div></div>;
}

export default function SessionDetail({id,role,onBack,onCancelled,onDirty}:{id:string;role:string;onBack:()=>void;onCancelled:(id:string)=>void;onDirty?:(value:boolean)=>void}) {
  const [detail,setDetail]=useState<Detail|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[success,setSuccess]=useState(""),[busy,setBusy]=useState(false);
  const serial=useRef(0),working=useRef(false);
  const [stageId,setStageId]=useState<string|null>(null),[evidenceDirty,setEvidenceDirty]=useState(false),[paramsDirty,setParamsDirty]=useState(false);
  const [draftRevision,setDraftRevision]=useState(0);
  const [dirtyResults,setDirtyResults]=useState<Record<string,boolean>>({});
  const setResultDirty=useCallback((id:string,value:boolean)=>setDirtyResults(old=>{if(!!old[id]===value)return old;const next={...old};if(value)next[id]=true;else delete next[id];return next;}),[]);
  const [showAdd,setShowAdd]=useState(false),[available,setAvailable]=useState<Cadet[]>([]),[availableLoading,setAvailableLoading]=useState(false),[selected,setSelected]=useState<string[]>([]);
  const [showAssign,setShowAssign]=useState(false),[responsible,setResponsible]=useState("");
  const [showLink,setShowLink]=useState<Participant|null>(null),[matching,setMatching]=useState<Person[]>([]),[selectedPerson,setSelectedPerson]=useState(""),[peopleLoading,setPeopleLoading]=useState(false);
  const staff=useResponsibles(role==="officer");
  const refresh=useCallback(async(initial=false)=>{
    const seq=++serial.current;
    if(initial)setLoading(true);
    try{const data=await kmbRpc<Detail>("kmb_get_session",{p_session_id:id});if(seq===serial.current){setDetail(data);return true;}return false;}
    catch(e){if(seq===serial.current)setError(errorText(e));return false;}
    finally{if(seq===serial.current)setLoading(false);}
  },[id]);
  const invalidate=useCallback(()=>{serial.current++;},[]);
  useEffect(()=>{const timer=setTimeout(()=>void refresh(true),0);return()=>{clearTimeout(timer);invalidate();};},[refresh,invalidate]);
  const mutate:Mutate=useCallback(async(name,args,message)=>{
    if(working.current)return false;working.current=true;setBusy(true);setError("");setSuccess("");
    try{await kmbRpc(name,args);const ok=await refresh();if(ok){if(message)setSuccess(message);return true;}setError("Операция выполнена, но обновить карточку не удалось. Обновите данные перед повтором.");return false;}
    catch(e){setError(errorText(e));return false;}finally{working.current=false;setBusy(false);}
  },[refresh]);
  const resultsDirty=Object.keys(dirtyResults).length>0;
  const dirty=evidenceDirty||paramsDirty||resultsDirty;
  useEffect(()=>{onDirty?.(dirty||busy);},[dirty,busy,onDirty]);
  useEffect(()=>()=>onDirty?.(false),[onDirty]);
  const leave=()=>{if(!busy&&(!dirty||window.confirm("Есть несохранённые изменения. Выйти из карточки?")))onBack();};
  if(!detail)return <div className={s.root}><button className={s.secondary} onClick={onBack}>← К проведениям</button><Feedback error={error}/>{loading?<Empty>Загрузка проведения…</Empty>:<button className={s.secondary} onClick={()=>void refresh(true)}>Повторить загрузку</button>}</div>;

  const {session,participants,subjects,can_manage,can_conduct,can_reassign,can_edit_completed}=detail;
  const planned=session.status==="planned",active=session.status==="active",completed=session.status==="completed";
  const canEditEvidence=(active&&can_conduct)||can_edit_completed;
  const confirmed=session.evidence_completed_at!==null;
  const withEvidence=subjects.filter(x=>x.evidence.length>0).length;
  const evaluated=participants.filter(p=>p.result!==null).length;
  const passed=participants.filter(p=>p.result==="passed").length;
  const blocked=busy||dirty;
  const resultBlocked=busy||evidenceDirty||paramsDirty;
  const actionArgs={p_session_id:id};
  async function cancelSession() {
    if (working.current || blocked || !can_manage || !(planned || active)) return;
    working.current=true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result=await kmbRpc<{ok:boolean;status:string}>("kmb_cancel_session", {
        p_session_id:id,
        p_reason:"Отмена проведения через учебную часть."
      });
      if (!result?.ok || result.status!=="cancelled") {
        throw new Error("Сервер не подтвердил отмену. Обновите данные перед повтором.");
      }
      // Отменённая карточка больше недоступна инструктору. Возвращаемся в список,
      // не запрашивая её повторно и не отображая сообщение об успешной операции.
      invalidate();
      onCancelled(id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      working.current=false;
      setBusy(false);
    }
  }
  async function openAdd(){setShowAdd(true);setSelected([]);setAvailableLoading(true);setError("");try{setAvailable((await allCadets("waiting")).filter(c=>!c.in_open_session));}catch(e){setError(errorText(e));}finally{setAvailableLoading(false);}}
  async function openLink(p:Participant){setShowLink(p);setSelectedPerson("");setMatching([]);setPeopleLoading(true);setError("");try{setMatching((await activePersonnel()).filter(x=>normalizedName(x.full_name)===normalizedName(p.full_name)));}catch(e){setError(errorText(e));}finally{setPeopleLoading(false);}}
  function changeStage(next:string){if(stageId===next)return;if(dirty&&!window.confirm("Несохранённые изменения будут потеряны. Продолжить?"))return;setStageId(next);}
  function saveStage(subject:Subject,items:EvidenceDraft[]){return mutate("kmb_save_subject_evidence",{p_session_subject_id:subject.id,p_evidence:items.map(x=>x.id?{id:x.id,comment:x.comment||null}:x.type==="photo"?{type:"photo",file_path:x.file_path,file_name:x.file_name,comment:x.comment||null}:{type:"video",url:x.url,comment:x.comment||null}),p_expected_updated_at:session.updated_at});}
  return <div className={s.root}>
    <div className={s.actions}><button type="button" className={s.secondary} disabled={busy} onClick={leave}>← К проведениям</button><button type="button" className={s.secondary} disabled={busy} onClick={()=>{if(!dirty||window.confirm("Отбросить несохранённые изменения и обновить карточку?")){setStageId(null);setParamsDirty(false);setEvidenceDirty(false);setDirtyResults({});setDraftRevision(v=>v+1);void refresh();}}}>Обновить карточку</button></div>
    <header className={s.heading}><div><h2>{session.title}</h2><p>Ответственный: {session.responsible_name}</p></div><Badge tone={completed?"green":active?"blue":session.status==="cancelled"?"red":"gold"}>{sessionLabels[session.status]}</Badge></header>
    <Feedback error={error} success={success}/>
    <div className={s.card}><dl className={s.meta}><div><dt>Игровая дата</dt><dd>{displayDate(session.game_date)}</dd></div><div><dt>Ответственный</dt><dd>{session.responsible_profile_id?session.responsible_name:"Требуется назначение"}</dd></div><div><dt>Курсанты</dt><dd>{participants.length}</dd></div><div><dt>Материалы</dt><dd>{withEvidence}/{subjects.length} этапов</dd></div></dl>
      {can_reassign&&<div><button className={s.secondary} disabled={blocked||staff.loading} onClick={()=>{setResponsible(session.responsible_profile_id||"");setShowAssign(true);}}>Изменить ответственного</button></div>}
      {planned&&can_manage&&<SessionParams key={session.updated_at+":"+draftRevision} session={session} busy={busy} onDirty={setParamsDirty} onSave={(date,time,notes)=>mutate("kmb_update_session",{...actionArgs,p_expected_updated_at:session.updated_at,p_scheduled_at:scheduledTimestamp(date,time,session.scheduled_at),p_notes:notes.trim()||null})}/>}
      {(!planned||!can_manage)&&session.notes&&<p className={s.muted}>{session.notes}</p>}
      {session.cancellation_reason&&<div className={s.warn}>Причина отмены: {session.cancellation_reason}</div>}
    </div>

    <div className={s.heading}><h2>Состав участников</h2>{planned&&can_manage&&<button className={s.primary} disabled={blocked} onClick={()=>void openAdd()}>+ Добавить курсантов</button>}</div>
    {!participants.length?<Empty>В проведении пока нет курсантов.</Empty>:<div className={s.cards}>{participants.map(p=><article className={s.result} key={p.id}><div className={s.resultHeader}><h3>{p.full_name}</h3><Badge tone={p.result==="passed"?"green":p.result==="failed"?"red":p.cadet_status==="awaiting_results"?"blue":"gold"}>{p.result==="passed"?(completed?"КМБ пройден":"Результат: зачёт"):p.result==="failed"?(completed?"Не прошёл КМБ":"Результат: незачёт"):cadetLabels[p.cadet_status]}</Badge></div>{active&&confirmed&&p.result&&<Badge tone="blue">{cadetLabels[p.cadet_status]}</Badge>}
      {planned&&can_manage&&<div><button className={s.danger} disabled={blocked} onClick={()=>{if(window.confirm("Исключить курсанта из этого проведения?"))void mutate("kmb_remove_session_cadet",{...actionArgs,p_cadet_id:p.cadet_id},"Курсант удалён из состава.");}}>Удалить из состава</button></div>}
      {active&&confirmed&&can_conduct?<><ResultEditor key={p.updated_at+":"+draftRevision} participant={p} busy={resultBlocked} onDirty={setResultDirty} onSave={(pass,why,notes)=>mutate("kmb_record_result",{...actionArgs,p_cadet_id:p.cadet_id,p_passed:pass,p_expected_updated_at:p.updated_at,p_failure_reason:why.trim()||null,p_result_notes:notes.trim()||null},"Результат сохранён.")}/><div><button className={s.secondary} disabled={blocked} onClick={()=>void openLink(p)}>Привязать существующего военнослужащего</button></div></>:<>{p.failure_reason&&<p className={s.muted}>Причина: {p.failure_reason}</p>}{p.result_notes&&<p className={s.muted}>{p.result_notes}</p>}{p.evaluator_name&&<p className={s.muted}>Результат оформил: {p.evaluator_name}</p>}</>}
    </article>)}</div>}

    <div className={s.heading}><div><h2>Этапы проведения КМБ</h2><p>Подтверждённые материалы: {withEvidence} из {subjects.length}</p></div>{confirmed&&<Badge tone="green">Материалы подтверждены</Badge>}</div>
    <div className={s.progress}><span style={{width:`${subjects.length?withEvidence/subjects.length*100:0}%`}}/></div>
    {subjects.map(subject=><article className={s.stage} key={subject.id}><div className={s.stageHeader}><h3>{subject.subject_name}</h3><Badge tone={subject.evidence.length?"green":"gold"}>{subject.evidence.length?subject.evidence.length+" материалов":"Обязательно"}</Badge></div>
      {stageId===subject.id&&canEditEvidence?<EvidenceEditor key={subject.id+":"+session.updated_at} session={session} subject={subject} busy={busy} allowEmpty={!confirmed&&!completed} onDirty={setEvidenceDirty} save={items=>saveStage(subject,items)}/>:<>{subject.evidence.length>0&&<div className={s.files}>{subject.evidence.map(e=><div className={s.file} key={e.id}><EvidenceCard item={toDraft(e)}/>{e.comment&&<p className={s.muted}>{e.comment}</p>}</div>)}</div>}{canEditEvidence&&<div><button className={s.secondary} disabled={busy||paramsDirty||resultsDirty} onClick={()=>changeStage(subject.id)}>{subject.evidence.length?"Редактировать материалы":"Добавить материалы"}</button></div>}</>}
      {stageId===subject.id&&canEditEvidence&&<button className={s.secondary} disabled={busy||evidenceDirty} onClick={()=>setStageId(null)}>Закрыть редактирование</button>}
    </article>)}
    {planned&&can_conduct&&<button className={s.primary} disabled={blocked||!participants.length} onClick={()=>{if(window.confirm("Начать КМБ? После начала состав будет зафиксирован."))void mutate("kmb_start_session",actionArgs,"Проведение КМБ начато.");}}>Начать проведение КМБ</button>}
    {active&&can_conduct&&!confirmed&&<button className={s.primary} disabled={blocked||withEvidence!==subjects.length||!subjects.length} onClick={()=>{if(window.confirm("Подтвердить доказательства всех этапов? Курсанты перейдут в ожидание результатов."))void mutate("kmb_confirm_evidence",{...actionArgs,p_expected_updated_at:session.updated_at},"Материалы подтверждены. Выставьте индивидуальные результаты.");}}>Подтвердить материалы</button>}
    {active&&can_conduct&&confirmed&&<div className={s.card}><h3>Завершение КМБ</h3><p className={s.muted}>Оценено: {evaluated}/{participants.length} · Прошли: {passed} · Не прошли: {evaluated-passed}</p><button className={s.primary} disabled={blocked||!participants.length||evaluated!==participants.length||withEvidence!==subjects.length} onClick={()=>{if(window.confirm(`Завершить КМБ? Успешные курсанты будут зачислены в личный состав: ${passed}. Остальные вернутся в ожидание: ${participants.length-passed}. `))void mutate("kmb_finish_session",{...actionArgs,p_expected_updated_at:session.updated_at},"КМБ завершён. Результаты сохранены, мероприятие перемещено в архив.");}}>Завершить КМБ</button></div>}
    {(planned||active)&&can_manage&&<button type="button" className={s.danger} disabled={blocked} onClick={()=>void cancelSession()}>Отменить КМБ</button>}

    {showAdd&&<Modal title="Добавить курсантов" busy={busy} onClose={()=>setShowAdd(false)}>{availableLoading?<Empty>Загрузка курсантов…</Empty>:<CadetChecklist items={available} selected={selected} onChange={setSelected} disabled={busy}/>}<Feedback error={error}/><button className={s.primary} disabled={busy||!selected.length} onClick={async()=>{if(await mutate("kmb_add_session_cadets",{...actionArgs,p_cadet_ids:selected},"Состав обновлён."))setShowAdd(false);}}>Добавить выбранных</button></Modal>}
    {showAssign&&<Modal title="Сменить ответственного" busy={busy} onClose={()=>setShowAssign(false)}><ResponsibleSelect items={staff.items} value={responsible} onChange={setResponsible} anyOfficer disabled={busy||staff.loading}/><Feedback error={error||staff.error}/><p className={s.muted}>Курсанты мероприятия будут закреплены за новым ответственным.</p><button className={s.primary} disabled={busy||!responsible} onClick={async()=>{if(await mutate("kmb_reassign_session",{...actionArgs,p_responsible_profile_id:responsible},"Ответственный изменён."))setShowAssign(false);}}>Сохранить назначение</button></Modal>}
    {showLink&&<Modal title="Связать существующую карточку" busy={busy} onClose={()=>setShowLink(null)}><strong>{showLink.full_name}</strong>{peopleLoading?<Empty>Поиск совпадающих карточек…</Empty>:!matching.length?<Empty>Не найдены действующие военнослужащие с таким ФИО.</Empty>:<Field label="Карточка личного состава"><select value={selectedPerson} onChange={e=>setSelectedPerson(e.target.value)} disabled={busy}><option value="">Выберите карточку</option>{matching.map(p=><option key={p.id} value={p.id}>{p.full_name} · {p.id.slice(0,8)}</option>)}</select></Field>}<p className={s.muted}>Убедитесь, что это тот же военнослужащий. Его звание, должность и дата зачисления сохранятся.</p><Feedback error={error}/><button className={s.primary} disabled={busy||!selectedPerson} onClick={async()=>{if(await mutate("kmb_link_existing_personnel",{p_cadet_id:showLink.cadet_id,p_personnel_id:selectedPerson},"Карточка привязана."))setShowLink(null);}}>Подтвердить привязку</button></Modal>}
  </div>;
}
