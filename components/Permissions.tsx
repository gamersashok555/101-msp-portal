"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Account } from "./Accounts";
import "./accounts.css";
import PermissionsMatrix from "./PermissionsMatrix";

const roles = {admin:"Администратор",officer:"Офицер",instructor:"Инструктор",soldier:"Солдат"};
type Role = keyof typeof roles;
export default function Permissions({role}: {role:string}) {
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [filter,setFilter]=useState("");
  const [search,setSearch]=useState("");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [reload,setReload]=useState(0);
  const [selected,setSelected]=useState<Account|null>(null);
  const [nextRole,setNextRole]=useState<Role>("soldier");
  const [reason,setReason]=useState("");
  const [saving,setSaving]=useState(false);
  const [mutationError,setMutationError]=useState("");
  useEffect(()=>{
    let cancelled=false;
    if(role!=="admin") {setAccounts([]);setSelected(null);setLoading(false);return;}
    setLoading(true);setError("");
    async function load(){
      try {
        const {data,error}=await supabase.rpc("get_accounts_registry");
        if(error) throw error;
        if(!Array.isArray(data)) throw new Error("Некорректный ответ сервера");
        if(!cancelled) setAccounts(data);
      } catch(e){if(!cancelled){setAccounts([]);setError((e as {message?:string})?.message || "Не удалось загрузить аккаунты");}}
      finally{if(!cancelled)setLoading(false);}
    }
    void load();return ()=>{cancelled=true;};
  },[role,reload]);
  async function save(){
    if(role!=="admin"||!selected||selected.is_own||selected.is_blocked||saving||nextRole===selected.role||!reason.trim()||reason.trim().length>2000)return;
    setSaving(true);setMutationError("");
    try{
      const {error}=await supabase.rpc("update_account_role",{p_account_id:selected.id,p_new_role:nextRole,p_reason:reason.trim()});
      if(error)throw error;
      setNotice("Системная роль изменена.");setSelected(null);setReload(n=>n+1);
    }catch(e){setMutationError((e as {message?:string})?.message||"Не удалось изменить роль");}
    finally{setSaving(false);}
  }
  if(role!=="admin")return <div className="accounts-empty">Недостаточно полномочий.</div>;
  const q=search.trim().toLowerCase();
  const filtered=accounts.filter(a=>(!filter||a.role===filter)&&(!q||[a.username,a.email,a.full_name].some(v=>v?.toLowerCase().includes(q))));
  return <section className="accounts-root">
    <header className="accounts-header"><div><h2>Права доступа</h2><p>Управление системными ролями</p></div><button disabled={loading||saving||!!selected} onClick={()=>setReload(n=>n+1)}>Обновить</button></header>
    <PermissionsMatrix />
    {notice&&<p role="status" className="accounts-active">{notice}</p>}
    {loading?<div className="accounts-empty">Загрузка...</div>:error?<div className="accounts-error" role="alert">{error}<button onClick={()=>setReload(n=>n+1)}>Повторить</button></div>:<>
      <div className="accounts-stats">{Object.entries(roles).map(([key,label])=><button key={key} aria-pressed={filter===key} style={{textAlign:"left",borderColor:filter===key?"var(--gold)":undefined}} onClick={()=>setFilter(filter===key?"":key)}><strong>{accounts.filter(a=>a.role===key).length}</strong><span>{label}</span></button>)}</div>
      <div className="accounts-filters"><input aria-label="Поиск пользователей" placeholder="Имя, почта или ФИО..." value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Фильтр роли" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Все роли</option>{Object.entries(roles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><button onClick={()=>{setFilter("");setSearch("");}}>Сбросить</button></div>
      <p className="accounts-muted">Найдено: {filtered.length} из {accounts.length}</p>
      <div className="accounts-list">{filtered.length===0?<div className="accounts-empty">Пользователи не найдены</div>:filtered.map(a=><article className="accounts-card" key={a.id}><div className="accounts-card-top"><h3>{a.full_name||a.username||"Без имени"} {a.is_own&&<small>Ваш аккаунт</small>}</h3><span className={a.is_blocked?"accounts-blocked":"accounts-active"}>{a.is_blocked?"Заблокирован":"Активен"}</span></div><p>{a.email||"—"}</p><p>{a.full_name ? `Логин: ${a.username || "—"}` : "Не привязан"}</p><div className="accounts-footer"><span className="accounts-role">{roles[a.role as Role]||a.role}</span><button disabled={a.is_own||a.is_blocked} onClick={()=>{setSelected(a);setNextRole(a.role in roles?a.role as Role:"soldier");setReason("");setMutationError("");setNotice("");}}>Изменить роль</button></div></article>)}</div>
    </>}
    {selected&&<div className="accounts-overlay"><div className="accounts-modal account-detail" role="dialog" aria-modal="true" aria-label="Изменение системной роли"><div className="accounts-card-top"><h3>Изменение системной роли</h3><button disabled={saving} onClick={()=>setSelected(null)}>Закрыть</button></div><p>{selected.full_name||selected.username||selected.id}</p><p>Текущая роль: {roles[selected.role as Role]||selected.role}</p><form className="account-operation" onSubmit={e=>{e.preventDefault();void save();}}><label>Новая роль<select disabled={saving} value={nextRole} onChange={e=>setNextRole(e.target.value as Role)}>{Object.entries(roles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Причина изменения<textarea required maxLength={2000} rows={4} disabled={saving} value={reason} onChange={e=>setReason(e.target.value)}/></label><p className="accounts-muted">{reason.length} / 2000. Воинское звание и должность не меняются.</p>{nextRole==="admin"&&<p className="accounts-blocked">Пользователь получит административные полномочия.</p>}{mutationError&&<p className="accounts-error" role="alert">{mutationError}</p>}<div className="account-actions"><button type="button" disabled={saving} onClick={()=>setSelected(null)}>Отмена</button><button type="submit" disabled={saving||nextRole===selected.role||!reason.trim()}>{saving?"Сохранение...":"Изменить роль"}</button></div></form></div></div>}
  </section>;
}
