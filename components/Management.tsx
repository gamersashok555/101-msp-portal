
"use client";

import { useState } from "react";
import Accounts from "./Accounts";
import Permissions from "./Permissions";
import Structure from "./Structure";
import Audit from "./Audit";
import Settings from "./Settings";
import SignatureSettings from "./SignatureSettings";
import DeletedReports from "./DeletedReports";
import DeletedOrders from "./DeletedOrders";
import CategoryDeletion from "./CategoryDeletion";
import CategoryRestore from "./CategoryRestore";
import "./structure.css";

const modules = [
  {
    id: "signature",
    title: "Электронная подпись",
    description: "Загрузка и замена личной подписи для заверения приказов.",
    icon: "✎",
    admin: false,
  },
  {
    id: "accounts",
    title: "Управление аккаунтами",
    description: "Учётные записи, привязка личного состава и блокировки.",
    icon: "♙",
    admin: true,
  },
  {
    id: "permissions",
    title: "Права доступа",
    description: "Системные роли и матрица полномочий.",
    icon: "⚿",
    admin: true,
  },
  {
    id: "structure",
    title: "Организационно-штатная структура",
    description: "Подразделения, должности, звания и укомплектованность.",
    icon: "▦",
    admin: false,
  },
  {
    id: "audit",
    title: "Технический аудит",
    description: "Журнал операций портала.",
    icon: "▤",
    admin: true,
  },
  {
    id: "deleted-orders",
    title: "Корзина приказов",
    description: "Просмотр и восстановление удалённых приказов.",
    icon: "▧",
    admin: true,
  },
  {
    id: "deleted-reports",
    title: "Корзина рапортов",
    description: "Просмотр и восстановление удалённых рапортов.",
    icon: "▧",
    admin: true,
  },
  {
    id: "category-deletion",
    title: "Управление данными",
    description: "Предпросмотр, резервное копирование и массовое удаление по категориям.",
    icon: "⚠",
    admin: true,
  },
  {
    id: "category-restore",
    title: "Восстановление данных",
    description: "Проверка резервных копий JSON 1.0 и 2.0 и восстановление записей.",
    icon: "↺",
    admin: true,
  },
  {
    id: "settings",
    title: "Настройки портала",
    description: "Общие параметры информационной системы.",
    icon: "⚙",
    admin: true,
  },
];

export default function Management({
  role,
}: {
  role: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);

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
                  {m.icon}
                </strong>

                <h3>{m.title}</h3>
                <p>{m.description}</p>

                <small>Открыть раздел →</small>
              </button>
            ))}
          </div>
        ) : current.id === "accounts" ? (
          <Accounts role={role} />
        ) : current.id === "permissions" ? (
          <Permissions role={role} />
        ) : current.id === "structure" ? (
          <Structure role={role} />
        ) : current.id === "audit" ? (
          <Audit role={role} />
        ) : current.id === "deleted-orders" ? (
          <DeletedOrders role={role} />
        ) : current.id === "deleted-reports" ? (
          <DeletedReports role={role} />
        ) : current.id === "category-deletion" ? (
          <CategoryDeletion role={role} />
        ) : current.id === "category-restore" ? (
          <CategoryRestore role={role} />
        ) : current.id === "signature" ? (
          <SignatureSettings />
        ) : current.id === "settings" ? (
          <Settings role={role} />
        ) : null}
      </section>
    </div>
  );
}
