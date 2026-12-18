"use client";

import PermissionsMatrix from "./PermissionsMatrix";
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


export default function Accounts({role}: {role: string}) {
  const [accounts,setAccounts] = useState<Account[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [search,setSearch] = useState("");
  const [roleFilter,setRoleFilter] = useState("");
  const [status,setStatus] = useState("");
  const [linked,setLinked] = useState("");
  const [menu,setMenu] = useState<string|null>(null);
  const [selected,setSelected] = useState<string|null>(null);
  const [deleting,setDeleting] = useState<string|null>(null);
  const [deleteError,setDeleteError] = useState("");
  async function removeAccount(a: Account) {
    if (deleting || a.is_own || !window.confirm(`Удалить аккаунт ${a.email || a.username || a.id}? Действие необратимо.`)) return;
    setDeleting(a.id); setDeleteError("");
    try {
      const {data:{session}} = await supabase.auth.getSession();
      if (!session) throw new Error("Необходима авторизация");
      const response = await fetch("/api/admin/delete-account", {method:"POST", headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({id:a.id})});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Не удалось удалить аккаунт");
      setSelected(null); setReload(n=>n+1);
    } catch(e) { setDeleteError(e instanceof Error ? e.message : "Ошибка удаления"); } finally {setDeleting(null);}
  }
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
    <div className="accounts-breadcrumb">Управление <span aria-hidden="true">/</span> Аккаунты и доступ</div>
    <header className="accounts-header"><div><h2>Аккаунты и доступ</h2><p>Учётные записи и системные полномочия</p></div><div className="accounts-toolbar"><InviteUser onInvited={()=>setReload(n=>n+1)} /></div></header>
    {deleteError && <div className="accounts-error" role="alert">{deleteError}</div>}
    {loading ? <div className="accounts-empty">Загрузка...</div> : error ? <div className="accounts-error" role="alert">{error}<button onClick={()=>setReload(n=>n+1)}>Повторить</button></div> : <>
      <div className="accounts-stats">{[["Всего аккаунтов",accounts.length],["Активные",accounts.filter(a=>!a.is_blocked).length],["Заблокировано",accounts.filter(a=>a.is_blocked).length]].map(([label,count])=><div key={label}><strong>{count}</strong><span>{label}</span></div>)}</div>
      <div className="accounts-filters">
        <input aria-label="Поиск аккаунтов" placeholder="Поиск по имени, почте или ФИО..." value={search} onChange={e=>setSearch(e.target.value)}/>
        <select aria-label="Системная роль" value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}><option value="">Все роли</option>{Object.entries(roles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <select aria-label="Состояние аккаунта" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Все состояния</option><option value="active">Активные</option><option value="blocked">Заблокированные</option></select>
        <select aria-label="Привязка" value={linked} onChange={e=>setLinked(e.target.value)}><option value="">Все привязки</option><option value="yes">Привязанные</option><option value="no">Не привязанные</option></select>
        <button onClick={()=>{setSearch("");setRoleFilter("");setStatus("");setLinked("");}}>Сбросить</button>
      </div>
      <p className="accounts-muted">Найдено: {filtered.length} из {accounts.length}</p>
      <div className="accounts-list"><div className="accounts-table-head"><span>Пользователь</span><span>Роль</span><span>Статус</span><span aria-label="Действия"/></div>{filtered.length===0 ? <div className="accounts-empty">Аккаунты не найдены</div> : filtered.map(a=><article className="accounts-card accounts-list-row" key={a.id}>
        <div className="accounts-user-cell"><div className="accounts-avatar" aria-hidden="true">{(a.full_name||a.username||"?").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()}</div>
        <div className="accounts-identity"><h3>{a.full_name || a.username || "Без имени"} {a.is_own && <small>Ваш аккаунт</small>}</h3><p className="accounts-muted">{a.email || "Почта не указана"}</p><p className="accounts-muted">{a.is_linked ? [a.rank,a.unit,a.position].filter(Boolean).join(" · ") || "Привязан" : "Аккаунт не привязан"}</p></div></div>
        <div className="accounts-role-cell"><span className="accounts-role">{roles[a.role] || a.role}</span></div><div className="accounts-status-cell"><span className={a.is_blocked?"accounts-blocked":"accounts-active"}>{a.is_blocked?"● Заблокирован":"● Активен"}</span></div>
        <div className="accounts-menu-wrap"><button type="button" className="accounts-menu-toggle" aria-label="Действия аккаунта" aria-expanded={menu===a.id} onClick={()=>setMenu(menu===a.id?null:a.id)}>⋮</button>{menu===a.id&&<><button className="accounts-menu-backdrop" aria-label="Закрыть меню" onClick={()=>setMenu(null)}/><div className="accounts-menu"><button onClick={()=>{setMenu(null);setSelected(a.id);}}>Управление аккаунтом</button>{!a.is_own&&<button className="accounts-danger" disabled={!!deleting} onClick={()=>{setMenu(null);void removeAccount(a);}}>Удалить аккаунт</button>}</div></>}</div>
      </article>)}</div>
      {account && <AccountCard account={account} onClose={()=>setSelected(null)} onChanged={()=>setReload(n=>n+1)} />}
    </>}
    <PermissionsMatrix />
  </section>;
}
