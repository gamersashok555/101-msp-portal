"use client";

import { KMB_ENABLED } from "@/lib/features";
import AdminRecordDelete from "@/components/AdminRecordDelete";
import { useState } from "react";
import { allCadets, displayDate, errorText, gameSchedule, kmbRpc, scheduledTimestamp, staffRole, type Cadet, type Session } from "@/lib/kmb";
import { Badge, CadetChecklist, Empty, Feedback, Field, Modal, useRecords } from "./Common";
import SessionDetail from "./SessionDetail";
import s from "./Kmb.module.css";

function EnabledKmbSessions({role,targetId,onDirty}:{role:string;targetId?:string;onDirty?:(value:boolean)=>void}) {
  const [selectedId,setSelectedId]=useState<string|null>(targetId||null);
  const [cancelledIds,setCancelledIds]=useState<Set<string>>(()=>new Set());
  const [status,setStatus]=useState<"planned"|"active"|"completed">("planned"),[search,setSearch]=useState("");
  const records=useRecords<Session>("kmb_list_sessions",status,!selectedId);
  const [showCreate,setShowCreate]=useState(false),[cadets,setCadets]=useState<Cadet[]>([]),[selected,setSelected]=useState<string[]>([]),[cadetsLoading,setCadetsLoading]=useState(false);
  const initial=gameSchedule();const [date,setDate]=useState(initial.date),[time,setTime]=useState(initial.time),[notes,setNotes]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const currentItems=records.items.filter(c=>!cancelledIds.has(c.id));
  const visible=currentItems.filter(c=>[c.title,c.responsible_name].some(v=>v.toLocaleLowerCase("ru-RU").includes(search.trim().toLocaleLowerCase("ru-RU"))));
  async function open(){setShowCreate(true);setError("");setSelected([]);const now=gameSchedule();setDate(now.date);setTime(now.time);setNotes("");setCadetsLoading(true);try{setCadets((await allCadets("waiting")).filter(c=>!c.in_open_session));}catch(e){setError(errorText(e));}finally{setCadetsLoading(false);}}
  async function create(e:React.FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError("");try{const res=await kmbRpc<{session_id:string}>("kmb_create_session",{p_scheduled_at:scheduledTimestamp(date,time),p_cadet_ids:selected,p_notes:notes.trim()||null});setShowCreate(false);setSelectedId(res.session_id);}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  function handleCancelled(id:string) {
    // Hide the cancelled item immediately, even before the list refresh completes.
    setCancelledIds(previous=>new Set(previous).add(id));
    setError("");
    setSelectedId(null);
    onDirty?.(false);
  }
  if(selectedId)return <SessionDetail key={selectedId} id={selectedId} role={role} onBack={()=>setSelectedId(null)} onCancelled={handleCancelled} onDirty={onDirty}/>;
  return <div className={s.root}>
    <header className={s.heading}><div><h2>Проведение КМБ</h2><p>Планирование, проведение и архив завершённых КМБ.</p></div><div className={s.actions}><button className={s.secondary} onClick={()=>void records.refresh()} disabled={records.loading}>Обновить</button>{staffRole(role)&&<button className={s.primary} onClick={()=>void open()}>+ Создать проведение КМБ</button>}</div></header>
    <div className={s.tabs}>{([["planned","Запланированные"],["active","Активные"],["completed","Архив"]] as const).map(([v,label])=><button type="button" key={v} className={s.tab} aria-pressed={status===v} onClick={()=>setStatus(v)}>{label}</button>)}</div>
    <div className={s.filters}><input placeholder="Поиск по дате или ответственному" aria-label="Поиск мероприятий" value={search} onChange={e=>setSearch(e.target.value)}/><span className={s.count}>Всего: {currentItems.length}</span></div>
    <Feedback error={records.error||(!showCreate?error:"")}/>
    {records.loading?<Empty>Загрузка проведений…</Empty>:!visible.length?<Empty>{search?"Мероприятия не найдены.":status==="completed"?"Архив пока пуст.":"В этом разделе пока нет проведений."}</Empty>:<div className={s.cards}>{visible.map(item=><article key={item.id} className={s.card}>
      <div className={s.cardHeader}><div><h3>{item.title}</h3><p className={s.muted}>Ответственный: {item.responsible_name}</p></div><Badge tone={item.status==="completed"?"green":item.status==="active"?"blue":"gold"}>{item.status==="completed"?"Завершено":item.status==="active"?"Активно":"Запланировано"}</Badge></div>
      <dl className={s.meta}><div><dt>Игровая дата</dt><dd>{displayDate(item.game_date)}</dd></div><div><dt>Участники</dt><dd>{item.participant_count}</dd></div><div><dt>Материалы</dt><dd>{item.subjects_with_evidence}/{item.subject_count}</dd></div></dl>
      <div className={s.progress}><span style={{width:`${item.subject_count?item.subjects_with_evidence/item.subject_count*100:0}%`}}/></div>
      <button type="button" className={s.secondary} onClick={()=>setSelectedId(item.id)}>Открыть проведение</button>
      {item.status==="completed"&&<AdminRecordDelete role={role} category="archive" id={item.id} label={item.title} onDeleted={records.refresh}/>}
    </article>)}</div>}
    {showCreate&&<Modal title="Создание проведения КМБ" busy={busy} onClose={()=>setShowCreate(false)}><form className={s.form} onSubmit={create}>
      <div className={s.grid}><Field label="Игровая дата"><input type="date" min="1987-01-01" max="1987-12-31" required value={date} onChange={e=>setDate(e.target.value)} disabled={busy}/></Field><Field label="Время (Москва)"><input type="time" required value={time} onChange={e=>setTime(e.target.value)} disabled={busy}/></Field></div>
      <p className={s.muted}>Ответственным автоматически станете вы. Если выбранная дата уже прошла, запланируется следующий игровой цикл.</p>
      {cadetsLoading?<Empty>Загрузка курсантов…</Empty>:<CadetChecklist items={cadets} selected={selected} onChange={setSelected} disabled={busy}/>}
      <Field label="Примечание"><textarea value={notes} maxLength={5000} onChange={e=>setNotes(e.target.value)} disabled={busy}/></Field>
      <Feedback error={error}/><button className={s.primary} type="submit" disabled={busy||!date||!time}>{busy?"Создание…":"Создать проведение"}</button>
    </form></Modal>}
  </div>;
}

export default function KmbSessions(props: Parameters<typeof EnabledKmbSessions>[0]) {
  return KMB_ENABLED ? <EnabledKmbSessions {...props} /> : null;
}
