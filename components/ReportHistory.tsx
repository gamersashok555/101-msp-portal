"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type HistoryEvent = {
    id: string;
    actor_name: string;
    action: string;
    previous_status: string | null;
    new_status: string | null;
    comment: string | null;
    details: Record<string, unknown> | null;
    created_at: string;
};

type HistoryData = {
    report_number: string;
    current_revision: number;
    history: HistoryEvent[];
};

function formatDate(value: string) {
    return new Date(value).toLocaleString("ru-RU");
}

function field(value: unknown): string {
    return typeof value === "string" || typeof value === "number"
        ? String(value) : "";
}

export default function ReportHistory({ reportId, refreshKey }: {
    reportId: string;
    refreshKey?: string;
}) {
    const [data, setData] = useState<HistoryData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError("");
        setData(null);
        async function load() {
            try {
                const { data, error } = await supabase.rpc(
                    "get_report_history", { p_report_id: reportId }
                );
                if (error) throw new Error(error.message);
                if (!data || !Array.isArray(data.history)) {
                    throw new Error("Некорректный ответ сервера");
                }
                if (!cancelled) setData(data as HistoryData);
            } catch (error) {
                if (!cancelled) setError(error instanceof Error
                    ? error.message : "Не удалось загрузить историю");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        void load();
        return () => { cancelled = true; };
    }, [reportId, refreshKey]);

    return (
        <section className="report-form-panel report-fields">
            <h3>История рассмотрения</h3>
            {loading ? <p>Загрузка истории...</p> : error ? (
                <div className="report-error">{error}</div>
            ) : data && (
                <>
                    <div className="report-card-meta">
                        <span>{data.report_number}</span>
                        <span>Текущая редакция №{data.current_revision}</span>
                    </div>
                    {data.history.length === 0 && <p>История пока пуста.</p>}
                    <div className="report-list">
                        {data.history.map((event, index) => {
                            const d = event.details || {};
                            const previous = field(d.previous_revision);
                            const next = field(d.new_revision);
                            const revision = field(d.revision_number);
                            return (
                                <article className="report-list-card" key={event.id}>
                                    <div className="report-card-top">
                                        <strong>{index + 1}. {event.action}</strong>
                                    </div>
                                    <div className="report-card-meta">
                                        <span>{formatDate(event.created_at)}</span>
                                        <span>{event.actor_name}</span>
                                    </div>
                                    <p>{[event.previous_status, event.new_status]
                                        .filter(Boolean).join(" → ")}</p>
                                    {previous && next ? (
                                        <p>Редакция №{previous} → №{next}</p>
                                    ) : revision && <p>Редакция №{revision}</p>}
                                    {event.comment && (
                                        <div className="report-card-resolution">
                                            <span>Комментарий</span>
                                            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{event.comment}</p>
                                        </div>
                                    )}
                                    {event.action === "Повторная подача" && (
                                        <details>
                                            <summary style={{ cursor: "pointer" }}>
                                                Предыдущая редакция №{previous || "—"}
                                            </summary>
                                            <div className="report-paper" style={{ marginTop: 12, overflowWrap: "anywhere" }}>
                                                <h3>{field(d.previous_title)}</h3>
                                                <div className="report-paper-content">
                                                    {field(d.previous_content) || "Содержание не сохранено"}
                                                </div>
                                                {field(d.previous_resolution) && (
                                                    <div>
                                                        <h4>Предыдущая резолюция</h4>
                                                        <p style={{ whiteSpace: "pre-wrap" }}>{field(d.previous_resolution)}</p>
                                                    </div>
                                                )}
                                                {field(d.previous_reviewed_at) && (
                                                    <p>Дата решения: {formatDate(field(d.previous_reviewed_at))}</p>
                                                )}
                                            </div>
                                        </details>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                </>
            )}
        </section>
    );
}
