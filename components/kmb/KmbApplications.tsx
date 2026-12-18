"use client";

import { KMB_ENABLED } from "@/lib/features";
import AdminRecordDelete from "@/components/AdminRecordDelete";
import { useState } from "react";
import { actualTime, applicationLabels, cadetLabels, errorText, kmbRpc, staffRole, type Application } from "@/lib/kmb";
import { Badge, ContactEditor, Empty, Feedback, Field, Modal, ResponsibleSelect, useHighlighted, useRecords, useResponsibles } from "./Common";
import s from "./Kmb.module.css";

function EnabledKmbApplications({role,targetId,onCadet}:{role:string;targetId?:string;onCadet:(id:string)=>void}) {
  const canReview=staffRole(role);
  const [status,setStatus]=useState<string|null>(targetId?null:"pending"),[search,setSearch]=useState("");
  const records=useRecords<Application>("kmb_list_applications",status);
  const staff=useResponsibles(canReview);
  const [selected,setSelected]=useState<Application|null>(null),[decision,setDecision]=useState<"approve"|"reject">("approve"),[responsible,setResponsible]=useState(""),[reason,setReason]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");
  useHighlighted(targetId,records.loading);
  const visible=records.items.filter(a=>[a.full_name,a.discord_contact,a.steam_id64].some(v=>v.toLocaleLowerCase("ru-RU").includes(search.trim().toLocaleLowerCase("ru-RU"))));
  const self=staff.items.find(i=>i.is_self);
  function open(a:Application,d:"approve"|"reject"){setSelected(a);setDecision(d);setReason("");setResponsible(self?.profile_id||"");setError("");setSuccess("");}
  async function review(e:React.FormEvent){e.preventDefault();if(!selected||busy)return;setBusy(true);setError("");try{
    await kmbRpc("kmb_review_application",{p_application_id:selected.id,p_decision:decision,p_responsible_profile_id:decision==="approve"&&role==="officer"?responsible||null:null,p_rejection_reason:decision==="reject"?reason.trim():null});
    setSuccess(decision==="approve"?"Заявка принята. Кандидат добавлен в реестр курсантов.":"Заявка отклонена.");setSelected(null);await records.refresh();
  }catch(e){setError(errorText(e));}finally{setBusy(false);}}
  return <div className={s.root}><header className={s.heading}><div><h2>Заявки на прохождение КМБ</h2><p>Рассмотрение заявок кандидатов и назначение ответственных.</p></div><button className={s.secondary} disabled={records.loading} onClick={()=>void records.refresh()}>Обновить</button></header>
    {canReview&&<ContactEditor onSaved={()=>void staff.refresh()}/>}
    <div className={s.tabs}>{([["pending","Новые"],["approved","Принятые"],["rejected","Отклонённые"],[null,"Все"]] as const).map(([v,label])=><button key={label} className={s.tab} aria-pressed={status===v} onClick={()=>{setStatus(v);setSearch("");}}>{label}</button>)}</div>
    <div className={s.filters}><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Поиск по ФИО, Discord или SteamID64" aria-label="Поиск заявки"/><span className={s.count}>Всего: {records.items.length}</span></div>
    <Feedback error={records.error||staff.error||(!selected?error:"")} success={success}/>
    {records.loading?<Empty>Загрузка заявок…</Empty>:!visible.length?<Empty>{search?"Заявки не найдены.":"В этом разделе пока нет заявок."}</Empty>:<div className={s.cards}>
    {visible.map(a=><article id={"kmb-"+a.id} className={s.card+" "+(a.id===targetId?s.highlight:"")} key={a.id}>
      <div className={s.cardHeader}><div><h3>{a.full_name}</h3><p className={s.muted}>Подана {actualTime(a.created_at)}</p></div><Badge tone={a.status==="approved"?"green":a.status==="rejected"?"red":"gold"}>{applicationLabels[a.status]}</Badge></div>
      <dl className={s.meta}><div><dt>Discord</dt><dd>{a.discord_contact}</dd></div><div><dt>SteamID64</dt><dd>{a.steam_id64}</dd></div>{a.responsible_name&&<div><dt>Ответственный</dt><dd>{a.responsible_name}</dd></div>}{a.cadet_status&&<div><dt>Курсант</dt><dd>{cadetLabels[a.cadet_status]}</dd></div>}{a.reviewer_name&&<div><dt>Рассмотрел</dt><dd>{a.reviewer_name}</dd></div>}</dl>
      {a.additional_info&&<p className={s.muted}>{a.additional_info}</p>}{a.rejection_reason&&<div className={s.warn}>Причина отказа: {a.rejection_reason}</div>}
      {a.can_review&&canReview?<div className={s.actions}><button className={s.primary} onClick={()=>open(a,"approve")}>Принять</button><button className={s.danger} onClick={()=>open(a,"reject")}>Отклонить</button></div>:a.cadet_id&&<button className={s.secondary} onClick={()=>onCadet(a.cadet_id!)}>Открыть в реестре курсантов</button>}
      <AdminRecordDelete role={role} category="applications" id={a.id} label={a.full_name} onDeleted={records.refresh}/>
    </article>)}</div>}
    {selected&&<Modal title={decision==="approve"?"Принятие заявки":"Отклонение заявки"} onClose={()=>{if(!busy)setSelected(null);}} busy={busy}>
      <strong>{selected.full_name}</strong><form className={s.form} onSubmit={review}>
      {decision==="approve"?(role==="officer"?<ResponsibleSelect items={staff.items} value={responsible} onChange={setResponsible} requireContact disabled={busy||staff.loading}/>:<p className={s.muted}>Ответственным автоматически станете вы. {!self?.contact_configured&&"Сначала укажите свой Discord."}</p>):<Field label="Причина отклонения"><textarea value={reason} onChange={e=>setReason(e.target.value)} required maxLength={2000} disabled={busy}/></Field>}
      <Feedback error={error}/><button type="submit" className={decision==="approve"?s.primary:s.danger} disabled={busy||(decision==="approve"?(role==="officer"?!staff.items.find(i=>i.profile_id===responsible)?.contact_configured:!self?.contact_configured):!reason.trim())}>{busy?"Сохранение…":decision==="approve"?"Подтвердить принятие":"Отклонить заявку"}</button></form>
    </Modal>}
  </div>;
}

export default function KmbApplications(props: Parameters<typeof EnabledKmbApplications>[0]) {
  return KMB_ENABLED ? <EnabledKmbApplications {...props} /> : null;
}
