"use client";

import PortalIcon from "@/components/PortalIcon";
import { useState } from "react";
import { KMB_ENABLED } from "@/lib/features";
import Instructors from "./Instructors";
import dynamic from "next/dynamic";
function Loading() { return <p role="status">Загрузка раздела…</p>; }
const Personnel = dynamic(() => import("./Personnel"), { loading: Loading });
const TrainingMaterials = dynamic(() => import("./TrainingMaterials"), { loading: Loading });
const NormativeDocuments = dynamic(() => import("./NormativeDocuments"), { loading: Loading });
const ServiceDocuments = dynamic(() => import("./ServiceDocuments"), { loading: Loading });

type PublicModule = "" | "materials" | "instructors" | "normative" | "service";
const training = [
  { id: "materials", icon: "book", name: "Учебные материалы", description: "Методические пособия и программы подготовки." },
  { id: "instructors", icon: "school", name: "Инструкторский состав", description: "Сведения об инструкторах учебной роты." }
] as const;
const documents = [
  { id: "normative", icon: "book", name: "Нормативные документы", description: "Уставы, положения, регламенты и инструкции." },
  { id: "service", icon: "folder", name: "Служебная документация", description: "Документы, доступные для публичного просмотра." }
] as const;
export default function PublicSections({section,role=""}:{section:string;role?:string}) {
  const [selected,setSelected]=useState<PublicModule>("");
  if(section==="Личный состав")return <Personnel role=""/>;
  const isTraining=section==="Учебная часть";
  return <div className="content portal-enter">
    <div className="training-heading"><div className="eyebrow">{isTraining?"ПРОФЕССИОНАЛЬНАЯ ПОДГОТОВКА":"АДМИНИСТРАТИВНОЕ УПРАВЛЕНИЕ"}</div><h1>{section}</h1><p>{isTraining?"Система подготовки личного состава 101-го гвардейского мотострелкового полка.":"Единая система регистрации, учёта и хранения документации полка."}</p></div>
    {!selected?<><h2 className="section-title">{isTraining?"Разделы учебной части":"Разделы документооборота"}</h2><div className="training-grid">{(isTraining?training.filter(module=>KMB_ENABLED||module.id!=="materials"):documents).map(module=><button type="button" key={module.id} className="training-card" onClick={()=>setSelected(module.id)}><div className="training-icon"><PortalIcon name={module.icon}/></div><h3>{module.name}</h3><p>{module.description}</p><span className="training-link">Открыть раздел →</span></button>)}</div></>:<><button type="button" className="training-back" onClick={()=>setSelected("")}>← Вернуться</button>{KMB_ENABLED&&selected==="materials"?<TrainingMaterials role=""/>:selected==="normative"?<NormativeDocuments role=""/>:selected==="service"?<ServiceDocuments role=""/>:selected==="instructors"?<Instructors role={role}/>:null}</>}
  </div>;
}
