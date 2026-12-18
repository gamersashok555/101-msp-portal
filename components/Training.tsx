"use client";

import PortalIcon from "@/components/PortalIcon";
import { useState } from "react";
import TrainingMaterials from "./TrainingMaterials";
import Instructors from "./Instructors";
import KmbApplications from "./kmb/KmbApplications";
import KmbCadets from "./kmb/KmbCadets";
import KmbSessions from "./kmb/KmbSessions";
import type { KmbTarget } from "@/lib/kmb";
import { KMB_ENABLED, KMB_TRAINING_TABS } from "@/lib/features";

const modules = [
  { icon: "file", id: "applications", name: "Заявки на КМБ", description: "Рассмотрение заявок и назначение ответственных." },
  { icon: "users", id: "cadets", name: "Реестр курсантов", description: "Курсанты, ответственные и результаты прохождения." },
  { icon: "check", id: "sessions", name: "Проведение КМБ", description: "Планирование, проведение и архив завершённых КМБ." },
  { icon: "book", id: "materials", name: "Учебные материалы", description: "Методические пособия и программы подготовки." },
  { icon: "school", id: "instructors", name: "Инструкторский состав", description: "Сведения об инструкторах учебной роты." }
];

export default function Training({role,initialTarget}:{role:string;initialTarget?:KmbTarget}) {
  const [active,setActive]=useState(KMB_ENABLED ? initialTarget?.tab||"" : "");
  const [targetId,setTargetId]=useState<string|undefined>(KMB_ENABLED ? initialTarget?.id : undefined);
  const [,setDirty]=useState(false);
  const staff=["admin","officer","instructor"].includes(role);
  function open(id:string,entityId?:string){if(!KMB_ENABLED && KMB_TRAINING_TABS.has(id))return;setDirty(false);setTargetId(entityId);setActive(id);}
  return <div className="content portal-enter" key={active||"root"}>
    <div className="training-heading"><div className="eyebrow">ПРОФЕССИОНАЛЬНАЯ ПОДГОТОВКА</div><h1>Учебная часть</h1><p>Система подготовки личного состава 101-го гвардейского мотострелкового полка</p></div>
    {!active?<><h2 className="section-title">Разделы учебной части</h2><div className="training-grid">{modules.filter(m=>(KMB_ENABLED||!KMB_TRAINING_TABS.has(m.id))&&(staff||m.id==="materials")).map(module=><button type="button" className="training-card" key={module.id} onClick={()=>open(module.id)}><div className="training-icon"><PortalIcon name={module.icon}/></div><h3>{module.name}</h3><p>{module.description}</p><span className="training-link">Открыть раздел →</span></button>)}</div></>:<>
      <button type="button" className="training-back" onClick={()=>open("")}>← Вернуться в учебную часть</button>
      {KMB_ENABLED&&active==="applications"&&staff?<KmbApplications role={role} targetId={targetId} onCadet={id=>open("cadets",id)}/>:KMB_ENABLED&&active==="cadets"&&staff?<KmbCadets role={role} targetId={targetId}/>:KMB_ENABLED&&active==="sessions"&&staff?<KmbSessions role={role} targetId={targetId} onDirty={setDirty}/>:KMB_ENABLED&&active==="materials"?<TrainingMaterials role={role}/>:active==="instructors"&&staff?<Instructors role={role}/>:<div className="panel">Раздел недоступен для текущей роли.</div>}
    </>}
  </div>;
}
