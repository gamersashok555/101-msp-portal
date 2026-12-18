"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { errorText, kmbRpc, type Cadet, type Page, type Responsible } from "@/lib/kmb";
import s from "./Kmb.module.css";

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: "gray" | "green" | "red" | "blue" | "gold" }) {
  return <span className={s.badge} data-tone={tone}>{children}</span>;
}
export function Feedback({ error, success }: {error?:string;success?:string}) {
  return <>{error && <div role="alert" className={s.error}>{error}</div>}{success && <div role="status" className={s.success}>{success}</div>}</>;
}
export function Empty({children}:{children:ReactNode}) {return <div className={s.empty}>{children}</div>;}
export function Field({label,children}:{label:string;children:ReactNode}) {return <label className={s.field}>{label}{children}</label>;}
export function Modal({title,onClose,children,busy=false}:{title:string;onClose:()=>void;children:ReactNode;busy?:boolean}) {
  const closeRef=useRef<HTMLButtonElement>(null);
  const closeHandler=useRef(onClose), busyRef=useRef(busy), dialogRef=useRef<HTMLElement>(null);
  useEffect(()=>{closeHandler.current=onClose;busyRef.current=busy;},[onClose,busy]);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    closeRef.current?.focus();
    const key=(event:KeyboardEvent)=>{
      if(event.key==="Escape"&&!busyRef.current){event.preventDefault();closeHandler.current();}
      if(event.key==="Tab"&&dialogRef.current){
        const nodes=Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]"));
        if(!nodes.length)return;
        if(event.shiftKey&&document.activeElement===nodes[0]){event.preventDefault();nodes[nodes.length-1].focus();}
        else if(!event.shiftKey&&document.activeElement===nodes[nodes.length-1]){event.preventDefault();nodes[0].focus();}
      }
    };
    document.addEventListener("keydown",key);
    return()=>{document.removeEventListener("keydown",key);previous?.focus();};
  },[]);
  return <div className={s.modalOverlay}><section ref={dialogRef} className={s.modal} role="dialog" aria-modal="true" aria-label={title}><div className={s.heading}><h3>{title}</h3><button ref={closeRef} type="button" className={s.secondary} disabled={busy} onClick={onClose}>Закрыть</button></div>{children}</section></div>;
}
export function useRecords<T>(rpc:string,status:string|null,enabled=true) {
  const [items,setItems]=useState<T[]>([]),[loading,setLoading]=useState(enabled),[error,setError]=useState("");
  const sequence=useRef(0);
  const refresh=useCallback(async()=>{
    if(!enabled)return;
    const id=++sequence.current;
    setLoading(true);setError("");
    try {
      const result:T[]=[];
      for(let offset=0;offset<10000;offset+=100) {
        const page=await kmbRpc<Page<T>>(rpc,{p_status:status,p_limit:100,p_offset:offset});
        if(id!==sequence.current)return;
        result.push(...page.items);
        if(!page.has_more)break;
      }
      if(id===sequence.current)setItems(result);
    } catch(e) {if(id===sequence.current)setError(errorText(e));}
    finally {if(id===sequence.current)setLoading(false);}
  },[rpc,status,enabled]);
  const invalidate=useCallback(()=>{sequence.current++;},[]);
  useEffect(()=>{const timer=setTimeout(()=>void refresh(),0);return()=>{clearTimeout(timer);invalidate();};},[refresh,invalidate]);
  return {items,loading,error,refresh};
}
export function useResponsibles(enabled:boolean) {
  const [items,setItems]=useState<Responsible[]>([]),[error,setError]=useState(""),[loading,setLoading]=useState(enabled);
  const serial=useRef(0);
  const refresh=useCallback(async()=>{if(!enabled)return;const id=++serial.current;setLoading(true);setError("");try{const data=await kmbRpc<Responsible[]>("kmb_list_responsibles");if(id===serial.current)setItems(data);}catch(e){if(id===serial.current)setError(errorText(e));}finally{if(id===serial.current)setLoading(false);}},[enabled]);
  const invalidate=useCallback(()=>{serial.current++;},[]);
  useEffect(()=>{const timer=setTimeout(()=>void refresh(),0);return()=>{clearTimeout(timer);invalidate();};},[refresh,invalidate]);
  return {items,loading,error,refresh};
}
export function ResponsibleSelect({items,value,onChange,requireContact=false,anyOfficer=false,disabled=false}:{
  items:Responsible[];value:string;onChange:(value:string)=>void;requireContact?:boolean;anyOfficer?:boolean;disabled?:boolean;
}) {
  return <Field label="Ответственный за КМБ"><select value={value} onChange={e=>onChange(e.target.value)} required disabled={disabled}>
    <option value="">Выберите ответственного</option>
    {items.filter(v=>anyOfficer||v.is_self||v.role==="instructor").map(item=><option key={item.profile_id} value={item.profile_id} disabled={requireContact&&!item.contact_configured}>{item.full_name}{item.is_self?" (я)":""}{requireContact&&!item.contact_configured?" — Discord не указан":""}</option>)}
  </select></Field>;
}
export function ContactEditor({onSaved}:{onSaved:()=>void}) {
  const [value,setValue]=useState(""),[original,setOriginal]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState(""),[success,setSuccess]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{let alive=true;kmbRpc<{discord_contact:string|null}>("kmb_get_my_contact").then(data=>{if(alive){setValue(data.discord_contact||"");setOriginal(data.discord_contact||"");}}).catch(e=>{if(alive)setError(errorText(e));}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[]);
  async function save(e:React.FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError("");setSuccess("");try{await kmbRpc("kmb_set_my_contact",{p_discord_contact:value.trim()});setOriginal(value.trim());setSuccess("Контакт сохранён.");onSaved();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  return <div className={s.contact}><div><strong>Контакт для кандидатов</strong><p className={s.muted}>{original?"Discord указан":"Укажите Discord перед принятием заявок."}</p></div><form onSubmit={save}><input aria-label="Ваш Discord" value={value} onChange={e=>setValue(e.target.value)} maxLength={100} placeholder="Имя пользователя Discord" required disabled={loading||busy}/><button className={s.secondary} type="submit" disabled={loading||busy||!value.trim()||value.trim()===original}>Сохранить</button></form>{(error||success)&&<Feedback error={error} success={success}/>}</div>;
}
export function CadetChecklist({items,selected,onChange,disabled=false}:{items:Cadet[];selected:string[];onChange:(v:string[])=>void;disabled?:boolean}) {
  const [search,setSearch]=useState("");
  const query=search.trim().toLocaleLowerCase("ru-RU");
  const visible=items.filter(c=>c.full_name.toLocaleLowerCase("ru-RU").includes(query));
  return <div className={s.form}><div className={s.footer}><strong>Курсанты</strong><span className={s.count}>Выбрано: {selected.length}</span></div>
    <input aria-label="Поиск курсанта" placeholder="Поиск по ФИО" value={search} onChange={e=>setSearch(e.target.value)}/>
    <div className={s.checklist}>{visible.length?visible.map(c=><label key={c.id} className={s.check}><input type="checkbox" checked={selected.includes(c.id)} disabled={disabled||(!selected.includes(c.id)&&selected.length>=100)} onChange={e=>onChange(e.target.checked?[...selected,c.id]:selected.filter(id=>id!==c.id))}/><span><strong>{c.full_name}</strong><small>{c.responsible_name}</small></span></label>):<p className={s.muted}>Нет доступных курсантов.</p>}</div>
  </div>;
}
export function useHighlighted(id:string|undefined,loading:boolean) {
  useEffect(()=>{if(id&&!loading){const timer=setTimeout(()=>document.getElementById("kmb-"+id)?.scrollIntoView({block:"start",behavior:"smooth"}),100);return()=>clearTimeout(timer);}},[id,loading]);
}
