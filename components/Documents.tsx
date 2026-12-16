"use client";

import { useState } from "react";
import Orders from "./Orders";
import Reports from "./Reports";
import NormativeDocuments from "./NormativeDocuments";
import ServiceDocuments from "./ServiceDocuments";

const modules = [
    {
        icon: "▤",
        name: "Приказы",
        description:
            "Регистрация и учёт приказов командования полка."
    },
    {
        icon: "✎",
        name: "Рапорты",
        description:
            "Регистрация и рассмотрение рапортов личного состава."
    },
    {
        icon: "§",
        name: "Нормативные документы",
        description:
            "Уставы, положения, регламенты и инструкции."
    },
    {
        icon: "▦",
        name: "Служебная документация",
        description:
            "Внутренняя документация полка и его подразделений."
    }
];

export default function Documents({ role }: { role: string }) {
    const [active, setActive] = useState("");

    return (
        <div className="content portal-enter" key={active || "root"}>

            {!active ? (
                <>
                    <div className="training-heading">
                        <div className="eyebrow">
                            АДМИНИСТРАТИВНОЕ УПРАВЛЕНИЕ
                        </div>

                        <h1>Документооборот</h1>

                        <p>
                            Единая система регистрации,
                            учёта и хранения служебной
                            документации 101-го гвардейского
                            мотострелкового полка.
                        </p>
                    </div>

                    <h2 className="section-title">
                        Разделы документооборота
                    </h2>

                    <div className="training-grid">
                        {modules.map(module => (
                            <button
                                className="training-card"
                                key={module.name}
                                onClick={() =>
                                    setActive(module.name)
                                }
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
                        ← Вернуться в документооборот
                    </button>

                    {active === "Приказы" ? (
                        <Orders role={role} />

                    ) : active === "Рапорты" ? (
                        <Reports role={role} />

                    ) : active === "Нормативные документы" ? (
                        <NormativeDocuments role={role} />

                    ) : active === "Служебная документация" ? (
                        <ServiceDocuments role={role} />
                    ) : (
                        <div className="panel">
                            <h2>{active}</h2>

                            <p>
                                Раздел находится в разработке.
                            </p>
                        </div>
                    )}
                </>
            )}

        </div>
    );
}