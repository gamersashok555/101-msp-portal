"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./structure.css";
import Units from "./Units";
import Positions from "./Positions";
import Ranks from "./Ranks";
import Staffing from "./Staffing";

type Unit = {id:number; name:string; description:string|null; is_active:boolean; personnel_count:number};
type Position = {id:number; name:string; unit_id:number; is_active:boolean; max_personnel:number|null; personnel_count:number};
type Summary = {total_personnel:number; active_units:number; active_positions:number; staff_limit:number; occupied_slots:number; vacant_slots:number; unassigned_personnel:number; excess_personnel:number};
const tabs = ["Структура полка", "Подразделения", "Штатные должности", "Воинские звания", "Укомплектованность"];
export default function Structure({role}:{role:string}) {
 const allowed = role === "admin" || role === "officer";
 const [tab,setTab] = useState(0);
 const [units,setUnits] = useState<Unit[]>([]);
 const [positions,setPositions] = useState<Position[]>([]);
 const [summary,setSummary] = useState<Summary|null>(null);
 const [loading,setLoading] = useState(true);
 const [error,setError] = useState("");
 const [reload,setReload] = useState(0);
 useEffect(()=>{
  let cancelled=false;
  if(!allowed) return;
  setLoading(true); setError("");
  async function load(){
   try {
    const [u,p,s]=await Promise.all([supabase.rpc("get_units_registry"),supabase.rpc("get_positions_registry"),supabase.rpc("get_staffing_statistics")]);
    if(u.error||p.error||s.error) throw u.error||p.error||s.error;
    if(!Array.isArray(u.data)||!Array.isArray(p.data)||!s.data?.summary) throw new Error("Некорректный ответ сервера");
    if(!cancelled){setUnits(u.data);setPositions(p.data);setSummary(s.data.summary);}
   } catch(e){if(!cancelled){setError((e as {message?:string})?.message||"Не удалось загрузить структуру");setSummary(null);setUnits([]);setPositions([]);}}
   finally{if(!cancelled)setLoading(false);}
  }
  void load(); return ()=>{cancelled=true;};
 },[allowed,role,reload]);
 if(!allowed)return <p>Недостаточно полномочий.</p>;
 const active=units.filter(u=>u.is_active).sort((a,b)=>a.id-b.id);
 return <section className="structure-root portal-enter" key={tab}>
  <header className="structure-header"><div><h2>Организационно-штатная структура</h2><p>101-й гвардейский мотострелковый полк</p></div><button onClick={()=>setReload(n=>n+1)} disabled={loading}>Обновить</button></header>
  <nav className="structure-tabs" aria-label="Разделы структуры">{tabs.map((name,i)=>role!=="admin"&&[1,2,3].includes(i)?null:<button key={name} aria-pressed={tab===i} onClick={()=>setTab(i)}>{name}</button>)}</nav>
  {tab===1?<Units role={role} onChanged={()=>setReload(n=>n+1)}/>:tab===2?<Positions role={role} onChanged={()=>setReload(n=>n+1)}/>:tab===3?<Ranks role={role} onChanged={()=>setReload(n=>n+1)}/>:tab===4?<Staffing role={role} reload={reload}/>:loading?<div className="structure-panel" role="status">Загрузка структуры…</div>:error?<div className="structure-panel structure-error" role="alert">{error} <button onClick={()=>setReload(n=>n+1)}>Повторить</button></div>:summary&&<>
   <div className="structure-stats">{[["Личный состав",summary.total_personnel],["Подразделения",summary.active_units],["Виды должностей",summary.active_positions],["Вакантные места",summary.vacant_slots]].map(([label,value])=><div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
   <div className="structure-hq"><small>Организационная структура</small><h3>101-й гвардейский мотострелковый полк</h3><span>{summary.total_personnel} военнослужащих</span></div>
   <div className="structure-branches">{active.map(u=>{const ps=positions.filter(p=>p.unit_id===u.id&&p.is_active).sort((a,b)=>a.id-b.id);return <article className="structure-panel" key={u.id}><h3>{u.name}</h3>{u.description&&<p>{u.description}</p>}<small>Личный состав: {u.personnel_count}</small><div className="structure-positions">{ps.length?ps.map(p=><div key={p.id}><span>{p.name}</span><strong className={p.max_personnel!==null&&p.personnel_count>p.max_personnel?"structure-error":""}>{p.personnel_count}/{p.max_personnel??"∞"}</strong></div>):<p>Должности отсутствуют</p>}</div></article>})}</div>
   {!active.length&&<div className="structure-panel">Нет действующих подразделений.</div>}
   {(summary.unassigned_personnel>0||summary.excess_personnel>0)&&<div className="structure-panel structure-error">Без корректного назначения: {summary.unassigned_personnel}. Сверх штатного лимита: {summary.excess_personnel}.</div>}
  </>}
 </section>;
}
