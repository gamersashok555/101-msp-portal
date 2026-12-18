"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
export default function AdminRecordDelete({role,category,id,label,onDeleted}:{role:string;category:string;id:string;label:string;onDeleted:()=>void|Promise<void>}) {
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 if(role!=="admin") return null;
 async function remove(){
  setBusy(true);setError("");
  try {
   const args={p_category:category,p_ids:[id],p_all:false};
   const preview=await supabase.rpc("admin_manage_portal_data",{...args,p_preview:true});
   if(preview.error) throw preview.error;
   if(Number(preview.data?.count)!==1) throw new Error("Запись отсутствует или недоступна для удаления.");
   const related=Object.entries(preview.data?.related||{}).map(([k,v])=>`${k}: ${v}`).join("\n");
   const reason=window.prompt(`Удаление: ${label}\n${related}\nУкажите причину необратимого удаления:`);
   if(!reason?.trim()) return;
   if(!window.confirm(`Удалить «${label}» без возможности восстановления?`)) return;
   const result=await supabase.rpc("admin_manage_portal_data",{...args,p_preview:false,p_confirm_count:1,p_reason:reason.trim()});
   if(result.error) throw result.error;
   try { await onDeleted(); } catch {setError("Запись удалена. Обновите список вручную.");}
  } catch(e){setError(e instanceof Error?e.message:typeof e==="object"&&e!==null&&"message" in e?String(e.message):"Не удалось удалить запись.");}
  finally {setBusy(false);}
 }
 return <span style={{display:"inline-flex",flexDirection:"column",gap:4,margin:4}}><button type="button" disabled={busy} onClick={e=>{e.stopPropagation();void remove();}} style={{border:"1px solid #a34b4b",borderRadius:6,padding:"6px 10px",color:"#e88b8b",background:"transparent",cursor:"pointer"}}>{busy?"Удаление…":"Удалить"}</button>{error&&<span role="alert" style={{color:"#e88b8b",fontSize:12}}>{error}</span>}</span>;
}
