"use client";
import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import AuditDetails from './AuditDetails';
import './audit.css';
const categories=['Учётные записи','Права доступа','Личный состав','Учебная часть','Журнал занятий','Приказы','Рапорты','Документация','Организационная структура','Настройки портала','Прочее'];
export const roles:Record<string,string>={admin:'Администратор',officer:'Офицер',instructor:'Инструктор',soldier:'Военнослужащий'};
export const results:Record<string,string>={success:'Успешно',denied:'Отклонено',error:'Ошибка',unknown:'Не определён'};
export const dateLabel=(v:string|null)=>v?new Date(v).toLocaleString('ru-RU'):'Не зафиксировано';
type EventRow={id:string;user_id:string|null;actor_username:string|null;actor_full_name:string|null;actor_role:string|null;category:string;action:string;entity_id:string|null;result:string;created_at:string};
type Page={items:EventRow[];pagination:{total_count:number;total_pages:number;has_next:boolean;has_previous:boolean}};
export default function Audit({role,initialActorId=null}:{role:string;initialActorId?:string|null}){
 const [search,S]=useState(''),[category,C]=useState(''),[actorRole,R]=useState(''),[result,T]=useState(''),[from,F]=useState(''),[to,U]=useState(''),[actor,A]=useState<string|null>(initialActorId),[page,P]=useState(1),[size,Z]=useState(25),[data,D]=useState<Page|null>(null),[error,E]=useState(''),[loading,L]=useState(true),[reload,Q]=useState(0),[detail,I]=useState<string|null>(null);
 const [exporting,X]=useState(false),[exportError,XE]=useState('');
 useEffect(()=>{if(role!=='admin')return;let alive=true;L(true);E('');D(null);const timer=setTimeout(async()=>{try{const end=to?new Date(to+'T00:00:00'):null;if(end)end.setDate(end.getDate()+1);const {data,error}=await supabase.rpc('get_audit_logs',{p_search:search.trim()||null,p_category:category||null,p_actor_role:actorRole||null,p_result:result||null,p_date_from:from?new Date(from+'T00:00:00').toISOString():null,p_date_to:end?.toISOString()||null,p_actor_id:actor,p_page:page,p_page_size:size});if(error)throw error;if(alive)D(data as Page);}catch(e){if(alive)E((e as Error).message||'Не удалось загрузить журнал');}finally{if(alive)L(false);}},250);return()=>{alive=false;clearTimeout(timer);};},[role,search,category,actorRole,result,from,to,actor,page,size,reload]);
 if(role!=='admin')return <p>Недостаточно полномочий.</p>;
 const exportCsv=async()=>{
  if(exporting)return;
  X(true);XE('');
  try{
   const end=to?new Date(to+'T00:00:00'):null;if(end)end.setDate(end.getDate()+1);
   const params={p_search:search.trim()||null,p_category:category||null,p_actor_role:actorRole||null,p_result:result||null,p_date_from:from?new Date(from+'T00:00:00').toISOString():null,p_date_to:end?.toISOString()||null,p_actor_id:actor,p_page_size:100};
   const rows:EventRow[]=[];const seen=new Set<string>();
   for(let n=1;;n++){
    const {data,error}=await supabase.rpc('get_audit_logs',{...params,p_page:n});if(error)throw error;
    const batch=data as Page;
    if(batch.pagination.total_count>50000)throw new Error('Слишком много записей. Уточните фильтры (до 50 000 записей).');
    for(const row of batch.items){if(!seen.has(row.id)){seen.add(row.id);rows.push(row);}}
    if(!batch.pagination.has_next)break;
    if(n>=500)throw new Error('Уточните фильтры экспорта.');
   }
   const cell=(value:unknown)=>{let s=String(value??'');if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
   const lines=[['ID события','Дата и время (UTC)','Категория','Действие','ID пользователя','Имя пользователя','ФИО','Роль','ID объекта','Результат'],...rows.map(r=>[r.id,r.created_at?new Date(r.created_at).toISOString():'',r.category,r.action,r.user_id,r.actor_username,r.actor_full_name,roles[r.actor_role||'']||r.actor_role,r.entity_id,results[r.result]||r.result])];
   const blob=new Blob(['\uFEFF'+lines.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
   const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='audit-'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){XE((e as Error).message||'Не удалось экспортировать журнал');}finally{X(false);}
 };
 const reset=()=>{S('');C('');R('');T('');F('');U('');A(initialActorId);P(1);};
 return <section className="audit-root"><header className="audit-line"><div><h2>Технический аудит</h2><p>Защищённый журнал операций портала</p></div><div className="audit-line"><button onClick={()=>Q(x=>x+1)}>Обновить</button><button disabled={exporting||loading||!!error} onClick={exportCsv}>{exporting?'Экспорт…':'Экспорт CSV'}</button></div></header>{exportError&&<p role="alert" className="audit-error">{exportError}</p>}
 <div className="audit-panel audit-filters"><label>Поиск<input maxLength={200} value={search} placeholder="Имя, ФИО, действие, ID" onChange={e=>{S(e.target.value);P(1)}}/></label><label>Категория<select value={category} onChange={e=>{C(e.target.value);P(1)}}><option value="">Все категории</option>{categories.map(x=><option key={x}>{x}</option>)}</select></label><label>Роль<select value={actorRole} onChange={e=>{R(e.target.value);P(1)}}><option value="">Все роли</option>{Object.entries(roles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Результат<select value={result} onChange={e=>{T(e.target.value);P(1)}}><option value="">Все результаты</option>{Object.entries(results).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>С даты<input type="date" value={from} onChange={e=>{F(e.target.value);P(1)}}/></label><label>По дату включительно<input type="date" value={to} onChange={e=>{U(e.target.value);P(1)}}/></label><button onClick={reset}>Сбросить фильтры</button></div>
 {actor&&<div className="audit-panel audit-line"><span>История пользователя: {actor}</span><button onClick={()=>{A(null);P(1)}}>Весь журнал</button></div>}
 {loading?<p>Загрузка…</p>:error?<p role="alert" className="audit-error">{error}</p>:data&&<><p>Найдено записей: {data.pagination.total_count}</p><div className="audit-list">{data.items.map(e=><article className="audit-panel" key={e.id}><div className="audit-line"><strong>{e.action}</strong><span className={'audit-'+e.result}>{results[e.result]||e.result}</span></div><p>{e.category} · {dateLabel(e.created_at)}</p><p>{e.actor_full_name||e.actor_username||'Инициатор не зафиксирован'} · {roles[e.actor_role||'']||'Роль не зафиксирована'}</p><div className="audit-line"><button onClick={()=>I(e.id)}>Подробнее</button>{e.user_id&&<button onClick={()=>{A(e.user_id);P(1)}}>История пользователя</button>}</div></article>)}{!data.items.length&&<p>Записи не найдены.</p>}</div><footer className="audit-line"><label>На странице <select value={size} onChange={e=>{Z(Number(e.target.value));P(1)}}>{[25,50,100].map(n=><option key={n}>{n}</option>)}</select></label><div className="audit-line"><button disabled={!data.pagination.has_previous} onClick={()=>P(x=>x-1)}>←</button><span>{page} / {Math.max(1,data.pagination.total_pages)}</span><button disabled={!data.pagination.has_next} onClick={()=>P(x=>x+1)}>→</button></div></footer></>}
 {detail&&<AuditDetails id={detail} onClose={()=>I(null)}/>}</section>;
}
