"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./accounts.css";
import AccountCard from "./AccountCard";
import InviteUser from "./InviteUser";

export type Account = {
  blocked_at: string | null; blocked_by_name: string | null; block_reason: string | null; personnel_id: string | null; personnel_status: string | null; updated_at: string;
  id: string; username: string | null; email: string | null; role: string;
  created_at: string; last_sign_in_at: string | null; is_blocked: boolean;
  is_linked: boolean; is_own: boolean; full_name: string | null;
  rank: string | null; position: string | null; unit: string | null;
};
const roles: Record<string, string> = {admin:"Администратор",officer:"Офицер",instructor:"Инструктор",soldier:"Солдат"};
const date = (value: string | null) => value ? new Date(value).toLocaleString("ru-RU") : "—";

export default function Accounts({role}: {role: string}) {
  const [accounts,setAccounts] = useState<Account[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [search,setSearch] = useState("");
  const [roleFilter,setRoleFilter] = useState("");
  const [status,setStatus] = useState("");
  const [linked,setLinked] = useState("");
  const [selected,setSelected] = useState<string|null>(null);
  const [reload,setReload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if(role !== "admin") { setAccounts([]); setLoading(false); return; }
    setLoading(true); setError("");
    async function load() {
      try {
        const {data,error} = await supabase.rpc("get_accounts_registry");
        if(error) throw error;
        if(!cancelled) setAccounts(Array.isArray(data) ? data : []);
      } catch(e) {
        if(!cancelled) {setAccounts([]); setError((e as {message?:string})?.message || "Не удалось загрузить аккаунты");}
      } finally {if(!cancelled) setLoading(false);}
    }
    void load();
    return () => {cancelled = true;};
  },[role,reload]);
  if(role !== "admin") return <div className="accounts-empty">Недостаточно полномочий.</div>;
  const q = search.trim().toLowerCase();
  const filtered = accounts.filter(a => (!q || [a.username,a.email,a.full_name].some(v=>v?.toLowerCase().includes(q))) && (!roleFilter || a.role===roleFilter) && (!status || a.is_blocked===(status==="blocked")) && (!linked || a.is_linked===(linked==="yes")));
  const account = accounts.find(a=>a.id===selected);
  return <section className="accounts-root">
    <header className="accounts-header"><div><h2>Управление аккаунтами</h2><p>Реестр учётных записей портала</p></div><div style={{display:"flex",gap:10,flexWrap:"wrap"}}><InviteUser onInvited={()=>setReload(n=>n+1)} /><button onClick={()=>setReload(n=>n+1)} disabled={loading}>Обновить</button></div></header>
    {loading ? <div className="accounts-empty">Загрузка...</div> : error ? <div className="accounts-error" role="alert">{error}<button onClick={()=>setReload(n=>n+1)}>Повторить</button></div> : <>
      <div className="accounts-stats">{[["Всего аккаунтов",accounts.length],["Привязано",accounts.filter(a=>a.is_linked).length],["Не привязано",accounts.filter(a=>!a.is_linked).length],["Заблокировано",accounts.filter(a=>a.is_blocked).length]].map(([label,count])=><div key={label}><strong>{count}</strong><span>{label}</span></div>)}</div>
      <div className="accounts-filters">
        <input aria-label="Поиск аккаунтов" placeholder="Поиск по имени, почте или ФИО..." value={search} onChange={e=>setSearch(e.target.value)}/>
        <select aria-label="Системная роль" value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}><option value="">Все роли</option>{Object.entries(roles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <select aria-label="Состояние аккаунта" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Все состояния</option><option value="active">Активные</option><option value="blocked">Заблокированные</option></select>
        <select aria-label="Привязка" value={linked} onChange={e=>setLinked(e.target.value)}><option value="">Все привязки</option><option value="yes">Привязанные</option><option value="no">Не привязанные</option></select>
        <button onClick={()=>{setSearch("");setRoleFilter("");setStatus("");setLinked("");}}>Сбросить</button>
      </div>
      <p className="accounts-muted">Найдено: {filtered.length} из {accounts.length}</p>
      <div className="accounts-list">{filtered.length===0 ? <div className="accounts-empty">Аккаунты не найдены</div> : filtered.map(a=><article className="accounts-card" key={a.id}>
        <div className="accounts-card-top"><h3>{a.full_name || a.username || "Без имени"} {a.is_own && <small>Ваш аккаунт</small>}</h3><span className={a.is_blocked?"accounts-blocked":"accounts-active"}>{a.is_blocked?"Заблокирован":"Активен"}</span></div>
        <p>{a.email || "Почта не указана"}</p><p className="accounts-role">{roles[a.role] || a.role}</p>
        <p>{a.is_linked ? `Логин: ${a.username || "—"}` : "Аккаунт не привязан"}</p>{a.is_linked && <p className="accounts-muted">{[a.rank,a.unit,a.position].filter(Boolean).join(" · ")}</p>}
        <div className="accounts-footer"><div><span>Регистрация: {date(a.created_at)}</span><span>Последний вход: {date(a.last_sign_in_at)}</span></div><button onClick={()=>setSelected(a.id)}>Управление аккаунтом →</button></div>
      </article>)}</div>
      {account && <AccountCard account={account} onClose={()=>setSelected(null)} onChanged={()=>setReload(n=>n+1)} />}
    </>}
  </section>;
}
