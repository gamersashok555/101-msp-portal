"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
type Props = { orderId?: string; number?: string | null; date: string; title?: string | null; content?: string | null; basis?: string | null; signer?: string | null; rank?: string | null; position?: string | null; draft?: boolean; external?: boolean; summary?: string | null };
export default function OrderPaper(p: Props) {
 const [signature,setSignature]=useState("");
 useEffect(()=>{let active=true;setSignature("");if(p.orderId&&!p.draft&&!p.external){void (async()=>{const r=await supabase.rpc("get_order_signature_path",{p_order_id:p.orderId});if(r.error||!r.data)return;const s=await supabase.storage.from("order-signatures").createSignedUrl(r.data,300);if(active&&!s.error)setSignature(s.data.signedUrl);})();}return()=>{active=false;};},[p.orderId,p.draft,p.external]);
 const date = /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date.split("-").reverse().join(".") : p.date;
 return <article className="report-paper" style={{width: "100%", maxWidth: 794, minHeight: 560, margin: "24px auto", boxSizing: "border-box", background: "#eeeae0", color: "#252a25", fontFamily: "Times New Roman, serif", padding: "clamp(20px, 5vw, 40px)", border: "1px solid #d5cdbb", boxShadow: "0 6px 24px #0003", lineHeight: 1.6}}>
 <div className="report-paper-meta">{p.draft ? "ПРОЕКТ ПРИКАЗА" : p.external ? "РЕГИСТРАЦИОННАЯ КОПИЯ" : "ПРИКАЗ"}</div>
 <img src="/images/emblem.png" alt="Герб СССР" width={76} height={82} style={{display:"block", objectFit:"contain", margin:"12px auto"}} />
 <div style={{textAlign:"center", fontWeight:600}}>101-й гвардейский мотострелковый полк</div>
 <h2>ПРИКАЗ № {p.number || "[автоматически]"}</h2>
 <div style={{textAlign:"center", marginBottom:24}}>{date}</div>
 <h4 className="report-paper-title">{p.title || "Без заголовка"}</h4>
 <div className="report-paper-content">{p.content || (p.external ? (p.summary ? "Краткое содержание: " + p.summary : "Полный текст не внесён в реестр. Оригинал доступен по ссылке при её наличии.") : "[Текст приказа]")}</div>
 {p.basis && <div className="report-paper-content" style={{marginTop:24}}>Основание: {p.basis}</div>}
 <div style={{position:"relative", paddingTop:24, paddingBottom:!p.draft && !p.external ? 78 : 0, isolation:"isolate"}}>
 <div className="report-paper-footer" style={{flexWrap:"wrap", alignItems:"flex-end"}}><span>{[p.position,p.rank].filter(Boolean).join(" · ") || "Приказ издал"}</span><div style={{display:"flex",flexDirection:"column",alignItems:"flex-end"}}><i>{p.signer || "Не указан"}</i>{signature&&<img src={signature} alt="Личная подпись" style={{width:145,height:65,objectFit:"contain",mixBlendMode:"multiply"}}/>}</div></div>
 {!p.draft && !p.external && <img src="/images/stamp.png" alt="Печать канцелярии 101-го МСП" width={132} height={132} style={{position:"absolute", right:"24%", top:8, width:132, height:132, maxWidth:"42%", objectFit:"contain", transform:"rotate(-15deg)", opacity:0.72, mixBlendMode:"multiply", pointerEvents:"none", zIndex:1}} />}
 </div>
 </article>;
}
