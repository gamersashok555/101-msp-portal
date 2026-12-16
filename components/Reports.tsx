"use client";

import { useState } from "react";
import ReportForm from "./ReportForm";
import MyReports from "./MyReports";
import CommandReports from "./CommandReports";

type ReportsProps = {
    role: string;
};

const personalModules = [
    {
        icon: "✎",
        name: "Подать рапорт",
        description:
            "Создание и регистрация нового рапорта."
    },
    {
        icon: "▤",
        name: "Мои рапорты",
        description:
            "Просмотр поданных рапортов и решений командования."
    }
];

const commandModules = [
    {
        icon: "▦",
        name: "Реестр рапортов",
        description:
            "Регистрация и рассмотрение рапортов личного состава."
    },
    {
        icon: "▣",
        name: "Архив рапортов",
        description:
            "Хранение завершённых и отозванных рапортов."
    }
];

export default function Reports({ role }: ReportsProps) {

    const [active, setActive] = useState("");

    const canReview =
        role === "admin" ||
        role === "officer";

    const canSubmit = [
        "admin",
        "officer",
        "instructor",
        "soldier"
    ].includes(role);

    const modules = canReview
        ? [...personalModules, ...commandModules]
        : personalModules;

    if (!canSubmit) {

        return (
            <div className="panel">

                <h2>Доступ ограничен</h2>

                <p>
                    У вас отсутствуют полномочия
                    для работы с рапортами.
                </p>

            </div>
        );
    }

    return (

        <div className="reports-container portal-enter" key={active || "root"}>

            {!active ? (

                <>

                    <div className="training-heading">

                        <div className="eyebrow">
                            АДМИНИСТРАТИВНОЕ УПРАВЛЕНИЕ
                        </div>

                        <h1>Рапорты</h1>

                        <p>
                            Единая система подачи,
                            регистрации и рассмотрения
                            рапортов личного состава
                            101-го гвардейского
                            мотострелкового полка.
                        </p>

                    </div>

                    <h2 className="section-title">
                        Разделы системы рапортов
                    </h2>

                    <div className="training-grid">

                        {modules.map(module => (

                            <button
                                type="button"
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
                        type="button"
                        className="training-back"
                        onClick={() => setActive("")}
                    >
                        ← Вернуться к рапортам
                    </button>

                    {active === "Подать рапорт" ? (

                        <ReportForm />

                    ) : active === "Мои рапорты" ? (

                        <MyReports />

                    ) : active === "Реестр рапортов" &&
                        canReview ? (

                        <CommandReports
                            key="registry"
                            role={role}
                        />

                    ) : active === "Архив рапортов" &&
                        canReview ? (

                        <CommandReports
                            key="archive"
                            role={role}
                            archive={true}
                        />

                    ) : (

                        <div className="panel">
                            <h2>Доступ ограничен</h2>
                        </div>

                    )}

                </>

            )}

        </div>

    );
}