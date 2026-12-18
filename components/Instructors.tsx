"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { publicSupabase } from "@/lib/publicSupabase";
import { allCadets, kmbRpc, type StaffOverview, type Cadet } from "@/lib/kmb";
import { Modal } from "./kmb/Common";
import styles from "./Instructors.module.css";
import { KMB_ENABLED } from "@/lib/features";

type Row = {id:string;full_name:string;rank:string|null;position:string|null;unit:string|null;status:string|null};
const columns = [["full_name","ФИО"],["rank","Звание"],["position","Должность"],["unit","Подразделение"],["status","Статус"]] as const;
export default function Instructors({role}:{role:string;onOpenInstructor?:(id:string)=>void}) {
  const [rows,setRows]=useState<Row[]>([]),[search,setSearch]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState(""),[retry,setRetry]=useState(0);
  const [stats,setStats]=useState<StaffOverview[]>([]),[statsError,setStatsError]=useState(false),[selected,setSelected]=useState<Row|null>(null);
  const [cadets,setCadets]=useState<Cadet[]>([]),[cadetError,setCadetError]=useState(""),[cadetLoading,setCadetLoading]=useState(false);
  useEffect(()=>{
    let alive=true;
    async function load(){
      setLoading(true);setError("");setStats([]);setStatsError(false);
      try {
        const {data,error}=await (role?supabase:publicSupabase).rpc("get_instructors_registry");
        if(error||!Array.isArray(data))throw new Error(error?.message||"Некорректный ответ сервера.");
        if(alive)setRows(data as Row[]);
        if(KMB_ENABLED&&role){try{const result=await kmbRpc<StaffOverview[]>("kmb_staff_overview");if(alive)setStats(result);}catch{if(alive)setStatsError(true);}}
      }catch{if(alive)setError("Не удалось загрузить реестр.");}finally{if(alive)setLoading(false);}
    }
    void load();return()=>{alive=false;};
  },[role,retry]);
  useEffect(()=>{
    if(!KMB_ENABLED||!selected||!role)return;
    let alive=true;const id=selected.id;
    async function load(){
      setCadets([]);setCadetError("");setCadetLoading(true);
      try{
        const {data,error}=await supabase.from("personnel").select("profile_id").eq("id",id).single();
        if(error)throw error;
        const expected=stats.find(x=>x.personnel_id===id)?.active_cadets;
        const result=data?.profile_id?(await allCadets()).filter(c=>c.responsible_profile_id===data.profile_id&&c.status!=="passed"):[];
        if(expected!==undefined&&result.length!==Number(expected))throw new Error("Список недоступен полностью или данные изменились. Обновите реестр.");
        if(alive)setCadets(result);
      }catch(e){if(alive)setCadetError((e as {message?:string})?.message||"Не удалось загрузить список.");}finally{if(alive)setCadetLoading(false);}
    }
    void load();return()=>{alive=false;};
  },[selected,role,stats]);
  const filtered=rows.filter(row=>columns.some(([key])=>String(row[key]??"").toLocaleLowerCase("ru-RU").includes(search.trim().toLocaleLowerCase("ru-RU"))));
  return <div className="journal-container">
    <div className="journal-header"><div><h1>Инструкторский состав</h1><p>{role?"Реестр инструкторов":"Публичный реестр · только просмотр"}</p></div></div>
    <div className="journal-filters"><input className="journal-search" placeholder="Поиск по реестру..." aria-label="Поиск по реестру" value={search} onChange={e=>setSearch(e.target.value)}/><button type="button" className="journal-secondary-button" onClick={()=>setRetry(x=>x+1)} disabled={loading}>Обновить</button></div>
    {loading?<div className="journal-empty">Загрузка реестра...</div>:error?<div className="journal-error" role="alert">{error}</div>:!filtered.length?<div className="journal-empty">Записей нет.</div>:<div className="personnel-table-wrapper"><table className="personnel-table"><thead><tr>{columns.map(([key,label])=><th key={key}>{label}</th>)}</tr></thead><tbody>{filtered.map(row=>{const stat=stats.find(x=>x.personnel_id===row.id);return <InstructorRows key={row.id} row={row} role={role} stat={stat} statsError={statsError} onSelect={()=>setSelected(row)}/>;})}</tbody></table></div>}
    {KMB_ENABLED&&role&&selected&&<Modal title="Закреплённые курсанты" onClose={()=>setSelected(null)}><p>{selected.full_name}</p>{cadetLoading?<p>Загрузка...</p>:cadetError?<p role="alert">{cadetError}</p>:cadets.length?<ol>{cadets.map(c=><li key={c.id}>{c.full_name}</li>)}</ol>:<p>Нет закреплённых курсантов.</p>}</Modal>}
  </div>;
}
function InstructorRows({row,role,stat,statsError,onSelect}:{row:Row;role:string;stat?:StaffOverview;statsError:boolean;onSelect:()=>void}){
  return <><tr>{columns.map(([key])=><td key={key}>{key==="status"?<span className={`personnel-status ${row.status==="На службе"?"personnel-on-duty":row.status==="В отпуске"?"personnel-on-leave":"personnel-legacy"}`}>{row.status||"—"}</span>:row[key]||"—"}</td>)}</tr>{KMB_ENABLED&&role&&<tr><td colSpan={columns.length}><div className={styles.stats}><div className={styles.tile}><strong>{stat?.completed_sessions??"—"}</strong><span>Проведено КМБ</span></div><button type="button" className={styles.tile} onClick={onSelect}><strong>{stat?.active_cadets??"—"}</strong><span>Закреплено курсантов ›</span></button></div>{statsError&&<small>Показатели недоступны.</small>}</td></tr>}</>;
}
