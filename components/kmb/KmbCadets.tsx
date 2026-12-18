"use client";

import { KMB_ENABLED } from "@/lib/features";
import AdminRecordDelete from "@/components/AdminRecordDelete";
import { useState } from "react";
import { activePersonnel, actualTime, cadetLabels, displayDate, errorText, kmbRpc, staffRole, type Cadet, type Person } from "@/lib/kmb";
import { Badge, Empty, Feedback, Field, Modal, ResponsibleSelect, useHighlighted, useRecords, useResponsibles } from "./Common";
import s from "./Kmb.module.css";

function EnabledKmbCadets({role,targetId}:{role:string;targetId?:string}) {
  const [status,setStatus]=useState<string|null>(null),[search,setSearch]=useState("");
  const records=useRecords<Cadet>("kmb_list_cadets",status);
  const staff=useResponsibles(staffRole(role));
  const [showForm,setShowForm]=useState(false),[mode,setMode]=useState<"new"|"existing">("new"),[people,setPeople]=useState<Person[]>([]),[peopleLoading,setPeopleLoading]=useState(false);
  const [name,setName]=useState(""),[personnelId,setPersonnelId]=useState(""),[discord,setDiscord]=useState(""),[steam,setSteam]=useState(""),[notes,setNotes]=useState(""),[responsible,setResponsible]=useState("");
  const [reassign,setReassign]=useState<Cadet|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");
  useHighlighted(targetId,records.loading);
  const visible=records.items.filter(c=>[c.full_name,c.responsible_name,c.steam_id64||""].some(v=>v.toLocaleLowerCase("ru-RU").includes(search.trim().toLocaleLowerCase("ru-RU"))));
  const self=staff.items.find(i=>i.is_self);
  async function open(){setShowForm(true);setMode("new");setName("");setPersonnelId("");setDiscord("");setSteam("");setNotes("");setResponsible(self?.profile_id||"");setError("");setSuccess("");setPeopleLoading(true);try{setPeople(await activePersonnel());}catch(e){setError(errorText(e));}finally{setPeopleLoading(false);}}
  async function save(e:React.FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError("");try{await kmbRpc("kmb_create_manual_cadet",{
    p_full_name:mode==="new"?name.trim():null,p_personnel_id:mode==="existing"?personnelId:null,p_steam_id64:steam.trim()||null,p_discord_contact:discord.trim()||null,p_responsible_profile_id:role==="officer"?responsible||null:null,p_notes:notes.trim()||null});
    setShowForm(false);setSuccess("Курсант добавлен в реестр.");await records.refresh();
  }catch(e){setError(errorText(e));}finally{setBusy(false);}}
  async function saveReassign(e:React.FormEvent){e.preventDefault();if(!reassign||busy)return;setBusy(true);setError("");try{await kmbRpc("kmb_reassign_cadet",{p_cadet_id:reassign.id,p_responsible_profile_id:responsible});setReassign(null);setSuccess("Ответственный изменён.");await records.refresh();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  return <div className={s.root}><header className={s.heading}><div><h2>Реестр курсантов</h2><p>Кандидаты, ожидающие проведения КМБ, и результаты прохождения.</p></div><div className={s.actions}><button className={s.secondary} onClick={()=>void records.refresh()} disabled={records.loading}>Обновить</button>{staffRole(role)&&<button className={s.primary} onClick={()=>void open()}>+ Добавить курсанта</button>}</div></header>
    <div className={s.tabs}>{([[null,"Все"],["waiting","Ожидают КМБ"],["awaiting_results","Ожидают результатов"],["passed","КМБ пройден"]] as const).map(([v,label])=><button key={label} className={s.tab} aria-pressed={status===v} onClick={()=>setStatus(v)}>{label}</button>)}</div>
    <div className={s.filters}><input placeholder="Поиск по ФИО, ответственному или SteamID64" aria-label="Поиск курсанта" value={search} onChange={e=>setSearch(e.target.value)}/><span className={s.count}>Всего: {records.items.length}</span></div>
    <Feedback error={records.error||staff.error||(!showForm&&!reassign?error:"")} success={success}/>
    {records.loading?<Empty>Загрузка курсантов…</Empty>:!visible.length?<Empty>{search?"Курсанты не найдены.":"В реестре пока нет курсантов."}</Empty>:<div className={s.cards}>{visible.map(c=><article id={"kmb-"+c.id} className={s.card+" "+(targetId===c.id?s.highlight:"")} key={c.id}>
      <div className={s.cardHeader}><div><h3>{c.full_name}</h3><p className={s.muted}>{c.source==="application"?"Публичная заявка":"Ручное добавление"} · {actualTime(c.created_at)}</p></div><Badge tone={c.status==="passed"?"green":c.status==="awaiting_results"?"blue":"gold"}>{cadetLabels[c.status]}</Badge></div>
      <dl className={s.meta}><div><dt>Ответственный</dt><dd>{c.responsible_profile_id?c.responsible_name:"Требуется назначение"}</dd></div><div><dt>Discord</dt><dd>{c.discord_contact||"—"}</dd></div><div><dt>SteamID64</dt><dd>{c.steam_id64||"—"}</dd></div>{c.graduated_game_date&&<div><dt>Дата прохождения</dt><dd>{displayDate(c.graduated_game_date)}</dd></div>}</dl>
      {c.notes&&<p className={s.muted}>{c.notes}</p>}{c.in_open_session&&<Badge tone="blue">В составе проведения КМБ</Badge>}
      {role==="officer"&&c.status==="waiting"&&!c.in_open_session&&<div><button className={s.secondary} onClick={()=>{setReassign(c);setResponsible(c.responsible_profile_id||"");setError("");setSuccess("");}}>Изменить ответственного</button></div>}
      <AdminRecordDelete role={role} category={c.status==="passed"?"graduated":"cadets"} id={c.id} label={c.full_name} onDeleted={records.refresh}/>
    </article>)}</div>}
    {showForm&&<Modal title="Добавление курсанта" busy={busy} onClose={()=>setShowForm(false)}><form className={s.form} onSubmit={save}>
      <Field label="Источник"><select value={mode} onChange={e=>setMode(e.target.value as "new"|"existing")} disabled={busy}><option value="new">Новый кандидат</option><option value="existing">Существующий военнослужащий</option></select></Field>
      {mode==="new"?<Field label="Игровое ФИО"><input value={name} onChange={e=>setName(e.target.value)} minLength={3} maxLength={250} required disabled={busy}/></Field>:<Field label="Военнослужащий"><select required disabled={peopleLoading||busy} value={personnelId} onChange={e=>setPersonnelId(e.target.value)}><option value="">{peopleLoading?"Загрузка…":"Выберите военнослужащего"}</option>{people.map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}</select></Field>}
      <Field label="Discord (необязательно)"><input maxLength={100} value={discord} onChange={e=>setDiscord(e.target.value)} disabled={busy}/></Field>
      <Field label="SteamID64 (необязательно)"><input inputMode="numeric" pattern="[0-9]{17}" maxLength={17} value={steam} onChange={e=>setSteam(e.target.value)} disabled={busy}/></Field>
      {role==="officer"&&<ResponsibleSelect items={staff.items} value={responsible} onChange={setResponsible} disabled={staff.loading||busy}/>}
      <Field label="Примечание"><textarea maxLength={5000} value={notes} onChange={e=>setNotes(e.target.value)} disabled={busy}/></Field>
      <Feedback error={error}/><button type="submit" className={s.primary} disabled={busy||(mode==="existing"&&!personnelId)||(mode==="new"&&!name.trim())||(role==="officer"&&!responsible)}>{busy?"Сохранение…":"Добавить курсанта"}</button>
    </form></Modal>}
    {reassign&&<Modal title="Изменить ответственного" busy={busy} onClose={()=>setReassign(null)}><form className={s.form} onSubmit={saveReassign}><strong>{reassign.full_name}</strong><ResponsibleSelect items={staff.items} value={responsible} onChange={setResponsible} requireContact={reassign.source==="application"} anyOfficer disabled={busy}/><Feedback error={error}/><button type="submit" className={s.primary} disabled={busy||!responsible}>Сохранить</button></form></Modal>}
  </div>;
}

export default function KmbCadets(props: Parameters<typeof EnabledKmbCadets>[0]) {
  return KMB_ENABLED ? <EnabledKmbCadets {...props} /> : null;
}
