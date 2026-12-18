"use client";
import { useState } from "react";
import { KMB_ENABLED } from "@/lib/features";
type Level = 0 | 1 | 2;
type Entry = [string, Level, Level, Level, Level, string?];
const groups: {title:string; rows:Entry[]}[] = [
{title:"Личный состав",rows:[["Просмотр реестра",1,1,1,1],["Управление составом",1,1,0,0]]},
{title:"Учебная часть",rows:[["Просмотр учебных материалов",1,1,1,2,"Военнослужащие — общедоступные материалы."],["Управление курсантами",1,1,2,0,"Инструктор — в пределах назначенных курсантов и разрешённых операций."],["Проведение аттестации",1,1,2,0,"Инструктор — назначенные курсанты."],["Регистрация занятий",2,2,2,0,"Требуется привязка к личному составу."],["Редактирование занятий",1,1,2,0,"Инструктор — собственные записи."],["Удаление занятий",1,1,0,0],["Управление материалами",1,1,2,0,"Инструктор изменяет и удаляет собственные материалы."],["Регистрация выпуска",1,1,0,0]]},
{title:"Документооборот",rows:[["Просмотр приказов",1,1,1,0],["Регистрация приказов",1,1,0,0],["Подача рапортов",2,2,2,2,"Требуется привязка к личному составу."],["Рассмотрение рапортов",2,2,0,0,"Запрещено рассматривать собственные рапорты."],["Просмотр уставов",1,1,1,1],["Просмотр служебных документов",1,1,2,2,"Инструктор — общие и служебные; военнослужащий — общие."],["Управление документацией",1,1,0,0]]},
{title:"Управление",rows:[["Управление аккаунтами",1,0,0,0],["Изменение системных ролей",1,0,0,0],["Просмотр штатной структуры",1,1,0,0],["Изменение штатной структуры",1,0,0,0],["Технический аудит (план)",1,0,0,0],["Настройки портала (план)",1,0,0,0]]}
];
const labels=["Недоступно","Разрешено","С ограничениями"];
const symbols=["—","✓","◐"];
const colors=["#929a94","var(--success)","var(--gold)"];
export default function PermissionsMatrix(){
 const [open,setOpen]=useState(false);
 return <section className="accounts-card" style={{marginBottom:16}}>
 <div className="accounts-card-top"><h3>Матрица системных полномочий</h3><button type="button" aria-expanded={open} aria-controls="permissions-matrix" onClick={()=>setOpen(v=>!v)}>{open?"Свернуть":"Развернуть"}</button></div>
 <p className="accounts-muted">Целевая модель доступа. Не заменяет серверную проверку прав.</p>
 {open&&<div id="permissions-matrix"><div style={{overflowX:"auto"}}><table style={{width:"100%",minWidth:570,borderCollapse:"collapse",fontSize:13}}><thead><tr>{["Полномочия","Админ","Офицер","Инструктор","Военнослужащий"].map((h,i)=><th key={h} scope="col" style={{padding:10,textAlign:i===0?"left":"center"}}>{h}</th>)}</tr></thead>{groups.map(g=>g.title==="Учебная часть"&&!KMB_ENABLED?{title:g.title,rows:[...g.rows.filter(row=>["Просмотр учебных материалов","Управление материалами"].includes(row[0])),["Просмотр реестра инструкторов",1,1,1,1] as Entry]}:g).map(g=><tbody key={g.title}><tr><th colSpan={5} scope="rowgroup" style={{textAlign:"left",padding:10,color:"var(--gold)",background:"rgba(197,166,107,.08)"}}>{g.title}</th></tr>{g.rows.map(([name,a,o,i,v,note])=><tr key={name} style={{borderBottom:"1px solid rgba(150,160,150,.2)"}}><th scope="row" style={{textAlign:"left",fontWeight:400,padding:10}}>{name}{note&&<small style={{display:"block",opacity:.75,marginTop:4}}>{note}</small>}</th>{[a,o,i,v].map((level,index)=><td key={index} style={{textAlign:"center",padding:8,color:colors[level],fontSize:18}}><span aria-label={labels[level]} title={labels[level]}>{symbols[level]}</span></td>)}</tr>)}</tbody>)}</table></div><p style={{display:"flex",gap:16,flexWrap:"wrap"}}>{[1,2,0].map(level=><span key={level} style={{color:colors[level]}}>{symbols[level]} {labels[level]}</span>)}</p><p className="accounts-muted">Блокировка аккаунта ограничивает доступ независимо от роли. Разделы с пометкой «план» ещё не реализованы. Фактические политики проверяются на финальном этапе.</p></div>}
 </section>;
}
