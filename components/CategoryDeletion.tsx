"use client";
import { useState } from "react";
import { supabase } from "../lib/supabase";
import { KMB_ENABLED, isKmbDataCategory } from "@/lib/features";
import "./category-deletion.css";
const categories = [
 ["personnel","Личный состав"],["applications","Заявки на КМБ"],["cadets","Реестр курсантов"],["archive","Архив КМБ"],["exams","Аттестация"],["graduated","Выпущенные курсанты"],["materials","Учебные материалы"],["notifications","Уведомления"],["service_documents","Служебные документы"],["normative_documents","Нормативные документы"],["documents","Прочие документы"]
];
type Preview = { count:number; related:Record<string,number>; category:string };
export default function CategoryDeletion({role}:{role:string}) {
 const [category,setCategory]=useState("");
 const [all,setAll]=useState(false);
 const [ids,setIds]=useState("");
 const [preview,setPreview]=useState<Preview|null>(null);
 const [reason,setReason]=useState("");
 const [confirm,setConfirm]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [result,setResult]=useState("");
 const selected=Array.from(new Set(ids.trim().split(/[\s,;]+/).filter(Boolean)));
 const valid=!!category && (KMB_ENABLED||!isKmbDataCategory(category)) && (all || (selected.length>0 && selected.every(id=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))));
 function reset(){setPreview(null);setConfirm("");setReason("");setError("");setResult("");}
 async function execute(remove:boolean){
  if(role!=="admin"||busy||!valid|| (remove&&(!preview||preview.count===0||confirm!=="УДАЛИТЬ"||!reason.trim())))return;
  setBusy(true);setError("");setResult("");
  try{
   const {data,error:rpcError}=await supabase.rpc("admin_manage_portal_data",{p_category:category,p_ids:all?null:selected,p_all:all,p_preview:!remove,p_confirm_count:remove?preview!.count:null,p_reason:remove?reason.trim():null});
   if(rpcError)throw new Error(rpcError.message);
   if(data?.category!==category)throw new Error("Некорректный ответ сервера");
   if(remove){if(!Number.isSafeInteger(data.deleted))throw new Error("Не удалось подтвердить результат");setPreview(null);setConfirm("");setReason("");setResult(`Удалено записей: ${data.deleted}`);}
   else {if(!Number.isSafeInteger(data.count)||data.count<0)throw new Error("Некорректный предпросмотр");setPreview(data as Preview);setConfirm("");}
  }catch(e){setPreview(null);setConfirm("");setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }
 if(role!=="admin")return <p>Недостаточно полномочий.</p>;
 return <div className="cd-root">
 <header className="cd-header"><div><h2>Управление данными</h2><p>Выборочное удаление и очистка категорий портала.</p></div><span className="cd-badge">Администратор</span></header>
 <div className="cd-warning"><strong>Необратимое удаление</strong><p>Перед операцией сохраните резервную копию базы. Связанные записи могут блокировать удаление или удаляться согласно ограничениям базы. Файлы Storage не очищаются.</p></div>
 <section className="cd-section"><h3>Категория данных</h3><div className="cd-categories">{categories.filter(([id])=>KMB_ENABLED||!isKmbDataCategory(id)).map(([id,title])=><button type="button" key={id} disabled={busy} className={`cd-category ${category===id?"cd-selected":""}`} onClick={()=>{setCategory(id);setIds("");setAll(false);reset();}}><strong>{title}</strong></button>)}</div></section>
 {category&&<section className="cd-section"><h3>Объём удаления</h3><label className="cd-checkbox"><input type="checkbox" checked={all} disabled={busy} onChange={e=>{setAll(e.target.checked);reset();}}/><span>Вся категория</span></label>{!all&&<div className="cd-field"><label htmlFor="delete-ids">ID выбранных записей (UUID)</label><textarea id="delete-ids" value={ids} disabled={busy} onChange={e=>{setIds(e.target.value);reset();}} placeholder="По одному ID на строку"/></div>}<div className="cd-actions"><button className="cd-button" disabled={!valid||busy} onClick={()=>void execute(false)}>{busy?"Выполняется…":"Предпросмотр"}</button></div></section>}
 {preview&&<section className="cd-section"><h3>Подтверждение удаления</h3><div className="cd-summary"><span>Записей к удалению</span><strong>{preview.count}</strong></div>{Object.entries(preview.related||{}).map(([key,count])=><div key={key}>{({participants:"Участники",subjects:"Темы",evidence:"Доказательства"} as Record<string,string>)[key]||key}: {count}</div>)}<div className="cd-field"><label htmlFor="delete-reason">Причина</label><textarea id="delete-reason" maxLength={2000} disabled={busy} value={reason} onChange={e=>setReason(e.target.value)}/></div><div className="cd-field"><label htmlFor="delete-confirm">Введите УДАЛИТЬ</label><input id="delete-confirm" disabled={busy} value={confirm} onChange={e=>setConfirm(e.target.value)}/></div><button className="cd-danger-button" disabled={busy||!preview.count||!reason.trim()||confirm!=="УДАЛИТЬ"} onClick={()=>void execute(true)}>Удалить записи</button></section>}
 {error&&<div className="cd-error" role="alert">{error}</div>}{result&&<div className="cd-success" role="status">{result}</div>}
 </div>;
}
