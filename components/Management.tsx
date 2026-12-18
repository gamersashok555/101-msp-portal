
"use client";

import PortalIcon from "@/components/PortalIcon";

import { useState } from "react";
import Accounts from "./Accounts";
import Structure from "./Structure";
import Audit from "./Audit";
import Settings from "./Settings";
import CategoryDeletion from "./CategoryDeletion";
import CategoryRestore from "./CategoryRestore";
import "./structure.css";

const modules = [
  {
    id: "accounts",
    title: "Аккаунты и доступ",
    description: "Учётные записи, системные роли, матрица полномочий и блокировки.",
    icon: "users",
    admin: true,
  },
  {
    id: "structure",
    title: "Организационно-штатная структура",
    description: "Подразделения, должности, звания и укомплектованность.",
    icon: "network",
    admin: false,
  },
  {
    id: "audit",
    title: "Технический аудит",
    description: "Журнал операций портала.",
    icon: "file",
    admin: true,
  },
  {
    id: "category-deletion",
    title: "Управление данными",
    description: "Предпросмотр, резервное копирование и массовое удаление по категориям.",
    icon: "database",
    admin: true,
  },
  {
    id: "category-restore",
    title: "Восстановление данных",
    description: "Проверка резервных копий JSON 1.0 и 2.0 и восстановление записей.",
    icon: "restore",
    admin: true,
  },
  {
    id: "settings",
    title: "Настройки портала",
    description: "Общие параметры информационной системы.",
    icon: "settings",
    admin: true,
  },
];

export default function Management({
  role, initialTarget,
}: {
  role: string;
  initialTarget?: string;
}) {
  const [selected, setSelected] = useState<string | null>(initialTarget || null);

  if (role !== "admin" && role !== "officer") {
    return (
      <div className="content">
        <p role="alert">Недостаточно полномочий.</p>
      </div>
    );
  }

  const visible = modules.filter(
    (m) => !m.admin || role === "admin"
  );

  const current = visible.find(
    (m) => m.id === selected
  );

  return (
    <div className="content">
      <section
        className="structure-root portal-enter"
        key={selected || "root"}
      >
        <header className="structure-header">
          <div>
            <h2>Управление порталом</h2>
            <p>101-й гвардейский мотострелковый полк</p>
          </div>

          {current && (
            <button onClick={() => setSelected(null)}>
              ← К разделам управления
            </button>
          )}
        </header>

        {!current ? (
          <div className="structure-branches">
            {visible.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelected(m.id)}
                className="structure-panel"
                style={{
                  textAlign: "left",
                  alignContent: "start",
                }}
              >
                <strong
                  style={{
                    fontSize: 24,
                    color:
                      m.id === "category-deletion"
                        ? "#ef4444"
                        : m.id === "category-restore"
                          ? "#60a5fa"
                          : undefined,
                  }}
                  aria-hidden="true"
                >
                  <PortalIcon name={m.icon}/>
                </strong>

                <h3>{m.title}</h3>
                <p>{m.description}</p>

                <small>Открыть раздел →</small>
              </button>
            ))}
          </div>
        ) : current.id === "accounts" ? (
          <Accounts role={role} />
        ) : current.id === "structure" ? (
          <Structure role={role} />
        ) : current.id === "audit" ? (
          <Audit role={role} />
        ) : current.id === "category-deletion" ? (
          <CategoryDeletion role={role} />
        ) : current.id === "category-restore" ? (
          <CategoryRestore role={role} />
        ) : current.id === "settings" ? (
          <Settings role={role} />
        ) : null}
      </section>
    </div>
  );
}
