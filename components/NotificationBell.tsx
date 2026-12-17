"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import s from './NotificationBell.module.css';
type Notice = {id:string; title:string; message:string; category:string; priority:string; is_read:boolean; created_at:string};
export default function NotificationBell({onNavigate}:{onNavigate:(section:string)=>void}) {
 const [open,setOpen]=useState(false), [items,setItems]=useState<Notice[]>([]), [count,setCount]=useState(0), [error,setError]=useState(''), [busy,setBusy]=useState(false);
 const root=useRef<HTMLDivElement>(null), serial=useRef(0);
 const refresh=useCallback(async()=>{ const n=++serial.current; const {data,error}=await supabase.rpc('get_notifications',{p_limit:10}).abortSignal(AbortSignal.timeout(15000)); if(n!==serial.current)return; if(error){setError(error.message);return;} setItems(data?.items??[]);setCount(Number(data?.unread_count??0));setError(''); },[]);
 useEffect(()=>{
  let alive=true, connected=false;
  let channel:ReturnType<typeof supabase.channel>|undefined;
  let pending:ReturnType<typeof setTimeout>|undefined;
  let lastPoll=Date.now();
  const schedule=()=>{if(!alive)return; if(pending!==undefined)clearTimeout(pending); pending=setTimeout(()=>{pending=undefined;if(alive){lastPoll=Date.now();void refresh();}},250);};
  void refresh();
  void supabase.auth.getSession().then(({data})=>{
   if(!alive||!data.session)return;
   channel=supabase.channel('portal-notifications-'+data.session.user.id).on('postgres_changes',{event:'*',schema:'public',table:'notifications',filter:`recipient_id=eq.${data.session.user.id}`},()=>{schedule();window.dispatchEvent(new Event('portal-notifications-realtime'));}).subscribe(status=>{if(!alive)return;connected=status==='SUBSCRIBED';if(connected)schedule();});
  });
  const visibleRefresh=()=>{if(document.visibilityState==='visible')schedule();};
  const timer=setInterval(()=>{if(document.visibilityState==='visible'&&Date.now()-lastPoll>=(connected?120000:60000))schedule();},15000);
  document.addEventListener('visibilitychange',visibleRefresh);window.addEventListener('online',visibleRefresh);window.addEventListener('portal-notifications-changed',schedule);
  return()=>{alive=false;serial.current++;clearInterval(timer);if(pending!==undefined)clearTimeout(pending);document.removeEventListener('visibilitychange',visibleRefresh);window.removeEventListener('online',visibleRefresh);window.removeEventListener('portal-notifications-changed',schedule);if(channel)void supabase.removeChannel(channel);};
 },[refresh]);
 useEffect(()=>{if(!open)return; const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};},[open]);
 async function mark(id?:string,unread=false){setBusy(true);try{const result=id?await supabase.rpc(unread?'mark_notification_unread':'mark_notification_read',{p_notification_id:id}):await supabase.rpc('mark_all_notifications_read');if(result.error){setError(result.error.message);return;}await refresh();window.dispatchEvent(new Event('portal-notifications-realtime'));}finally{setBusy(false);}}
 const destinations:Record<string,string>={orders:'Документооборот',reports:'Документооборот',documents:'Документооборот',training:'Учебная часть',account:'Личный кабинет'};
 return <div ref={root} className={s.wrap}><button type="button" className={s.bell} aria-label={`Уведомления: ${count} непрочитанных`} aria-expanded={open} onClick={()=>{setOpen(!open);if(!open)void refresh();}}><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" strokeLinecap="round" strokeLinejoin="round"/></svg>{count>0&&<span className={s.count}>{count>99?'99+':count}</span>}</button>{open&&<section className={s.panel} aria-label="Последние уведомления"><div className={s.heading}><strong>Уведомления</strong><button disabled={busy||!count} onClick={()=>void mark()}>Прочитать все</button></div>{error&&<p role="alert" className={s.error}>{error}</p>}<div className={s.list}>{!items.length&&!error&&<p className={s.empty}>Уведомлений пока нет</p>}{items.map(n=><article key={n.id} className={`${s.item} ${!n.is_read?s.unread:''}`}><button className={s.body} disabled={busy} onClick={async()=>{if(!n.is_read)await mark(n.id);if(destinations[n.category]){onNavigate(destinations[n.category]);setOpen(false);}}}><strong>{n.title}</strong><span>{n.message}</span><small>{new Date(n.created_at).toLocaleString('ru-RU')}{n.priority==='critical'?' · Критическое':n.priority==='important'?' · Важное':''}</small></button><button className={s.toggle} disabled={busy} title={n.is_read?'Отметить непрочитанным':'Отметить прочитанным'} aria-label={n.is_read?'Отметить непрочитанным':'Отметить прочитанным'} onClick={()=>void mark(n.id,n.is_read)}>{n.is_read?'○':'✓'}</button></article>)}</div><div className={s.heading}><button onClick={()=>{setOpen(false);onNavigate("Уведомления");}}>Все уведомления →</button></div></section>}</div>;
}
