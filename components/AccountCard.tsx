"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Account } from "./Accounts";

type Person = {id:string;full_name:string;rank:string|null;unit:string|null;position:string|null};
type Entry = {id:string;action:string;actor_name:string;actor_full_name:string|null;created_at:string;details:Record<string,unknown>};
type Mode = "name"|"link"|"unlink"|"block"|"unblock"|"role"|null;
const roles:Record<string,string>={admin:"Администратор",officer:"Офицер",instructor:"Инструктор",soldier:"Солдат"};
const labels:Record<string,string>={previous_username:"Прежнее имя",new_username:"Новое имя",full_name:"Военнослужащий",reason:"Причина",previous_block_reason:"Причина прежней блокировки",previous_role:"Прежняя роль",new_role:"Новая роль"};
const date=(v:string|null)=>v?new Date(v).toLocaleString("ru-RU"):"—";
const message=(e:unknown)=>(e as {message?:string})?.message || "Не удалось выполнить операцию";
export default function AccountCard({account:a,onClose,onChanged}:{account:Account;onClose:()=>void;onChanged:()=>void}){
 const [mode,setMode]=useState<Mode>(null),[value,setValue]=useState(""),[person,setPerson]=useState(""),[search,setSearch]=useState("");
 const [people,setPeople]=useState<Person[]>([]),[history,setHistory]=useState<Entry[]>([]);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[historyLoading,setHistoryLoading]=useState(true);
 const [error,setError]=useState(""),[historyError,setHistoryError]=useState(""),[peopleError,setPeopleError]=useState("");
 const [revision,setRevision]=useState(0);
 const [nextRole,setNextRole]=useState(a.role);
 useEffect(()=>{let alive=true;setHistoryLoading(true);setHistoryError("");
  void (async()=>{try{const {data,error}=await supabase.rpc("get_account_history",{p_account_id:a.id});if(error)throw error;if(alive)setHistory(Array.isArray(data)?data:[]);}catch(e){if(alive){setHistory([]);setHistoryError(message(e));}}finally{if(alive)setHistoryLoading(false);}})();return()=>{alive=false;};},[a.id,revision]);
 useEffect(()=>{if(mode!=="link")return;let alive=true;setLoading(true);setPeopleError("");setPeople([]);
  void (async()=>{try{const {data,error}=await supabase.rpc("get_available_personnel");if(error)throw error;if(alive)setPeople(Array.isArray(data)?data:[]);}catch(e){if(alive)setPeopleError(message(e));}finally{if(alive)setLoading(false);}})();return()=>{alive=false;};},[mode,a.id]);
 function open(m:Mode){setMode(m);setNextRole(a.role);setValue(m==="name"?a.username||"":"");setPerson("");setSearch("");setError("");}
 const valid=mode==="role"?!a.is_own&&!a.is_blocked&&Object.prototype.hasOwnProperty.call(roles,nextRole)&&nextRole!==a.role&&value.trim().length>=1&&value.trim().length<=2000:mode==="name"?value.trim().length>=3&&value.trim().length<=50:mode==="link"?!!person&&!loading&&!peopleError:mode==="block"||mode==="unlink"?value.trim().length>=1&&value.trim().length<=2000:mode==="unblock";
 async function save(){if(!valid||busy)return;setBusy(true);setError("");try{
  const args={p_account_id:a.id};
  const result=mode==="role"?await supabase.rpc("update_account_role",{...args,p_new_role:nextRole,p_reason:value.trim()}):mode==="name"?await supabase.rpc("update_account_username",{...args,p_username:value.trim()}):mode==="link"?await supabase.rpc("link_account_personnel",{...args,p_personnel_id:person}):mode==="unlink"?await supabase.rpc("unlink_account_personnel",{...args,p_reason:value.trim()}):mode==="block"?await supabase.rpc("block_account",{...args,p_reason:value.trim()}):await supabase.rpc("unblock_account",args);
  if(result.error)throw result.error;setMode(null);setRevision(n=>n+1);onChanged();
 }catch(e){setError(message(e));}finally{setBusy(false);}}
 return <div className="accounts-overlay" onClick={()=>{if(!busy)onClose();}}><section className="accounts-modal account-detail" role="dialog" aria-modal="true" aria-label="Карточка аккаунта" onClick={e=>e.stopPropagation()}>
 <div className="accounts-card-top"><h3>{a.full_name||a.username||"Без имени"}</h3><button disabled={busy} onClick={onClose} aria-label="Закрыть">×</button></div>
 <p className={a.is_blocked?"accounts-blocked":"accounts-active"}>{a.is_blocked?"Заблокирован":"Активен"}{a.is_own?" · Ваш аккаунт":""}</p>
 <div className="account-detail-grid">{[["Логин",a.username],["Электронная почта",a.email],["Системная роль",roles[a.role]||a.role],["Регистрация",date(a.created_at)],["Последний вход",date(a.last_sign_in_at)],["Военнослужащий",a.full_name],["Звание",a.rank],["Подразделение",a.unit],["Должность",a.position],["Статус военнослужащего",a.personnel_status]].map(([k,v])=><div key={k}><span>{k}</span><strong>{v||"—"}</strong></div>)}</div>
 {a.is_blocked&&<div className="accounts-error"><p>Причина: {a.block_reason||"—"}</p><p>Заблокировал: {a.blocked_by_name||"—"}</p><p>Дата: {date(a.blocked_at)}</p></div>}
 <div className="account-actions"><button disabled={busy||a.is_own||a.is_blocked} onClick={()=>open("role")}>Изменить роль</button><button disabled={busy} onClick={()=>open("name")}>Изменить имя</button><button disabled={busy} onClick={()=>open(a.is_linked?"unlink":"link")}>{a.is_linked?"Отвязать":"Привязать"} военнослужащего</button><button disabled={busy||(!a.is_blocked&&a.is_own)} onClick={()=>open(a.is_blocked?"unblock":"block")}>{a.is_blocked?"Разблокировать":"Заблокировать"}</button></div>
 {mode&&<div className="account-operation"><h4>{{name:"Изменение имени",link:"Привязка военнослужащего",unlink:"Отвязка военнослужащего",block:"Блокировка аккаунта",unblock:"Разблокировка аккаунта",role:"Изменение системной роли"}[mode]}</h4>
 {mode==="name"&&<label>Новое имя<input disabled={busy} value={value} maxLength={50} onChange={e=>setValue(e.target.value)}/></label>}
 {mode==="role"&&<><p>Текущая роль: {roles[a.role]||a.role}</p><label>Новая роль<select disabled={busy} value={nextRole} onChange={e=>setNextRole(e.target.value)}>{Object.entries(roles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>{nextRole==="admin"&&<p className="accounts-error">Внимание: пользователь получит административные полномочия.</p>}</>}
 {(mode==="block"||mode==="unlink"||mode==="role")&&<label>Причина<textarea disabled={busy} value={value} maxLength={2000} onChange={e=>setValue(e.target.value)} rows={3}/></label>}
 {mode==="block"&&<p className="accounts-muted">Ограничивает доступ к порталу. Уже выданные подписанные ссылки могут действовать до истечения срока.</p>}
 {mode==="unlink"&&<p className="accounts-muted">Служебные записи не удаляются.</p>}
 {mode==="unblock"&&<p>Подтвердите снятие блокировки аккаунта.</p>}
 {mode==="link"&&<><input aria-label="Поиск военнослужащего" value={search} disabled={busy} onChange={e=>setSearch(e.target.value)} placeholder="Поиск по ФИО..."/>{loading?<p>Загрузка...</p>:peopleError?<p role="alert">{peopleError}</p>:<div className="account-people">{people.filter(p=>[p.full_name,p.rank,p.unit,p.position].some(v=>v?.toLowerCase().includes(search.toLowerCase()))).map(p=><label key={p.id}><input type="radio" name="personnel" disabled={busy} checked={person===p.id} onChange={()=>setPerson(p.id)}/><span>{p.full_name}<small>{[p.rank,p.unit,p.position].filter(Boolean).join(" · ")}</small></span></label>)}{!people.length&&<p>Нет доступных военнослужащих</p>}</div>}</>}
 {error&&<p className="accounts-error" role="alert">{error}</p>}<div className="account-actions"><button disabled={busy} onClick={()=>open(null)}>Отмена</button><button disabled={!valid||busy} onClick={()=>void save()}>{busy?"Сохранение...":"Подтвердить"}</button></div></div>}
 <h4>История административных действий</h4>{historyLoading?<p>Загрузка истории...</p>:historyError?<div className="accounts-error">{historyError}<button onClick={()=>setRevision(n=>n+1)}>Повторить</button></div>:history.length===0?<p className="accounts-muted">История пока отсутствует.</p>:<div className="account-history">{history.map(h=><article key={h.id}><strong>{h.action}</strong><small>{date(h.created_at)} · {h.actor_full_name||h.actor_name}</small>{Object.entries(labels).map(([k,label])=>typeof h.details?.[k]==="string"?<p key={k}>{label}: {String(h.details[k])}</p>:null)}</article>)}</div>}
 </section></div>;
}
