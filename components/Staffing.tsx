"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Metrics = {staff_limit:number; occupied_slots:number; vacant_slots:number; excess_personnel:number; unlimited_personnel:number; staffing_percentage:number|null};
type Summary = Metrics & {total_personnel:number; active_units:number; active_positions:number; unassigned_personnel:number};
type Unit = Metrics & {id:number; name:string; personnel_count:number; positions_count:number; limited_positions:number};
type Vacancy = {position_id:number; position_name:string; unit_id:number; unit_name:string; staff_limit:number; occupied:number; vacancies:number};
type Data = {summary:Summary; units:Unit[]; vacancies:Vacancy[]};
const percent = (n:number|null) => n===null ? "Не рассчитывается" : `${n.toLocaleString("ru-RU",{maximumFractionDigits:1})}%`;
function Meter({value}:{value:number|null}) {
 return value===null?<small>Нет лимитированных мест</small>:<div className="staffing-meter" role="progressbar" aria-label="Штатная укомплектованность" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><div style={{width:`${Math.max(0,Math.min(100,value))}%`}}/></div>;
}
export default function Staffing({role,reload=0}:{role:string;reload?:number}) {
 const allowed=role==="admin"||role==="officer";
 const [data,setData]=useState<Data|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [retry,setRetry]=useState(0);
 const [unit,setUnit]=useState("all");
 useEffect(()=>{
  let cancelled=false;
  if(!allowed)return;
  setLoading(true);setError("");
  async function load(){try{
   const {data,error}=await supabase.rpc("get_staffing_statistics");
   if(error)throw error;
   if(!data?.summary||!Array.isArray(data.units)||!Array.isArray(data.vacancies))throw new Error("Некорректный ответ сервера");
   if(!cancelled)setData(data as Data);
  }catch(e){if(!cancelled){setData(null);setError((e as {message?:string})?.message||"Не удалось загрузить статистику");}}
  finally{if(!cancelled)setLoading(false);}}
  void load();return()=>{cancelled=true;};
 },[allowed,role,reload,retry]);
 if(!allowed)return <p>Недостаточно полномочий.</p>;
 if(loading)return <div className="structure-panel" role="status">Загрузка укомплектованности…</div>;
 if(error||!data)return <div className="structure-panel structure-error" role="alert">{error||"Нет данных"}<button onClick={()=>setRetry(n=>n+1)}>Повторить</button></div>;
 const s=data.summary;
 const selected=data.units.some(u=>String(u.id)===unit)?unit:"all";
 const vacancies=data.vacancies.filter(v=>selected==="all"||String(v.unit_id)===selected);
 return <div className="staffing-root">
  <h3>Штатная укомплектованность</h3>
  <div className="structure-stats">{[["Личный состав",s.total_personnel],["Подразделения",s.active_units],["Виды должностей",s.active_positions],["Лимитированные места",s.staff_limit],["Занятые места",s.occupied_slots],["Вакантные места",s.vacant_slots],["На должностях без лимита",s.unlimited_personnel],["Без корректного назначения",s.unassigned_personnel]].map(([label,value])=><div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
  <article className="structure-panel"><h3>Общая укомплектованность</h3><strong className="staffing-percent">{percent(s.staffing_percentage)}</strong><Meter value={s.staffing_percentage}/><p>Занято {s.occupied_slots} из {s.staff_limit} штатных мест. Вакантно: {s.vacant_slots}.</p><small>Учитываются только должности с установленным лимитом.</small></article>
  {(s.excess_personnel>0||s.unassigned_personnel>0)&&<div className="structure-panel structure-error" role="alert">Сверх штатного лимита: {s.excess_personnel}. Без корректного назначения: {s.unassigned_personnel}.</div>}
  <h3>По подразделениям</h3>
  <div className="structure-branches">{data.units.map(u=><article className="structure-panel" key={u.id}><h3>{u.name}</h3><strong className="staffing-percent">{percent(u.staffing_percentage)}</strong><Meter value={u.staffing_percentage}/><div className="structure-positions">{[["Личный состав",u.personnel_count],["Виды должностей",u.positions_count],["Занято мест",`${u.occupied_slots}/${u.staff_limit}`],["Вакансии",u.vacant_slots],["Без лимита",u.unlimited_personnel],["Сверх лимита",u.excess_personnel]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div></article>)}</div>
  {!data.units.length&&<p>Нет действующих подразделений.</p>}
  <article className="structure-panel"><div className="structure-header"><h3>Вакантные должности</h3><select aria-label="Подразделение" value={selected} onChange={e=>setUnit(e.target.value)}><option value="all">Все подразделения</option>{data.units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
  {vacancies.length?<div className="staffing-table-wrap"><table className="staffing-table"><thead><tr><th>Должность</th><th>Подразделение</th><th>Занято / штат</th><th>Вакансии</th></tr></thead><tbody>{vacancies.map(v=><tr key={v.position_id}><td>{v.position_name}</td><td>{v.unit_name}</td><td>{v.occupied}/{v.staff_limit}</td><td>{v.vacancies}</td></tr>)}</tbody></table></div>:<p>Вакантных лимитированных мест нет.</p>}</article>
 </div>;
}
