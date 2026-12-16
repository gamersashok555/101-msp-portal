"use client";

import { useState } from "react";
import Cadets from "@/components/Cadets";
import Attestation from "@/components/Attestation";
import Graduation from "@/components/Graduation";
import TrainingMaterials from "./TrainingMaterials";
import TrainingJournal from "./TrainingJournal";
import Instructors from "./Instructors";

const modules = [
  {
    icon: "♟",
    name: "Реестр курсантов",
    description: "Учёт курсантов и контроль прохождения обучения.",
  },
  {
    icon: "▤",
    name: "Учебные материалы",
    description: "Методические пособия и программы подготовки.",
  },
  {
    icon: "✓",
    name: "Аттестация",
    description: "Проведение экзаменов и оценка знаний курсантов.",
  },
  {
    icon: "▦",
    name: "Журнал занятий",
    description: "Регистрация и учёт проведённых занятий.",
  },
  {
    icon: "★",
    name: "Инструкторский состав",
    description: "Сведения об инструкторах учебной роты.",
  },
  {
    icon: "◆",
    name: "Выпуск курсантов",
    description: "Регистрация приказов и оформление завершения обучения.",
  },
];

export default function Training({ role }: { role: string }) {
  const [selected, setActive] = useState("");
  const isStaff = ["admin", "officer", "instructor"].includes(role);
  const visibleModules = modules.filter(module => isStaff || ["Учебные материалы", "Аттестация", "Инструкторский состав"].includes(module.name));
  const active = visibleModules.some(module => module.name === selected) ? selected : "";

  return (
    <div className="content portal-enter" key={active || "root"}>
      <div className="training-heading">
        <div className="eyebrow">
          ПРОФЕССИОНАЛЬНАЯ ПОДГОТОВКА
        </div>

        <h1>Учебная часть</h1>

        <p>
          Система подготовки личного состава
          101-го гвардейского мотострелкового полка
        </p>
      </div>

      {!active ? (
        <>
          <h2 className="section-title">
            Разделы учебной части
          </h2>

          <div className="training-grid">
            {visibleModules.map((module) => (
              <button
                className="training-card"
                key={module.name}
                onClick={() => setActive(module.name)}
              >
                <div className="training-icon">
                  {module.icon}
                </div>

                <h3>{module.name}</h3>
                <p>{module.description}</p>

                <span className="training-link">
                  Открыть раздел →
                </span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <button
            className="training-back"
            onClick={() => setActive("")}
          >
            ← Вернуться в учебную часть
          </button>

          {active === "Реестр курсантов" ? (
            <Cadets role={role} />
          ) : active === "Учебные материалы" ? (
            <TrainingMaterials role={role} />
          ) : active === "Аттестация" ? (
            <Attestation role={role} />
          ) : active === "Журнал занятий" ? (
            <TrainingJournal role={role} />
          ) : active === "Инструкторский состав" ? (
            <Instructors role={role} />
          ) : active === "Выпуск курсантов" ? (
            <Graduation />
          ) : (
            <div className="panel">
              <h2>{active}</h2>
              <p>Раздел находится в разработке.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}