"use client";

import PortalIcon from "@/components/PortalIcon";

import { useState } from "react";
import NormativeDocuments from "./NormativeDocuments";
import ServiceDocuments from "./ServiceDocuments";

const modules = [
    {
        icon: "book",
        name: "Нормативные документы",
        description:
            "Уставы, положения, регламенты и инструкции."
    },
    {
        icon: "folder",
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
                                    <PortalIcon name={module.icon}/>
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

                    {active === "Нормативные документы" ? (
                        <NormativeDocuments role={role} />
                    ) : active === "Служебная документация" ? (
                        <ServiceDocuments role={role} />
                    ) : null}
                </>
            )}

        </div>
    );
}