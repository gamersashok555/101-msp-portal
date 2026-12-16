"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import ReportHistory from "./ReportHistory";

type Props = {
    reportId: string;
    refreshKey?: string;
};

type Recipient = {
    code: string;
    recipient_type: string;
    position?: string;
    position_title?: string;
    full_name?: string | null;
    rank?: string | null;
};

type Report = {
    id: string;
    report_number: string;
    category_name: string;
    category_code: string;
    author_full_name: string;
    author_rank: string | null;
    author_unit: string | null;
    author_position: string | null;
    title: string;
    content: string;
    status: string;
    recipients: Recipient[];
    reviewer_name: string | null;
    reviewer_rank: string | null;
    reviewer_position: string | null;
    resolution: string | null;
    submitted_at: string;
    review_started_at: string | null;
    reviewed_at: string | null;
    updated_at: string;
    revision_number: number;
};

const statusClasses: Record<string, string> = {
    "Подан": "submitted",
    "На рассмотрении": "reviewing",
    "Одобрен": "approved",
    "Отклонён": "rejected",
    "Возвращён на доработку": "revision",
    "Принят к сведению": "acknowledged",
    "Отозван": "withdrawn"
};

function formatDate(
    value: string | null,
    includeTime = false
) {
    if (!value) return "—";

    const date = new Date(value);

    return includeTime
        ? date.toLocaleString("ru-RU", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        })
        : date.toLocaleDateString("ru-RU");
}

function shortName(value: string) {

    const parts = value.trim().split(/\s+/);

    return [
        parts[0],
        ...parts.slice(1).map(
            part => part[0] + "."
        )
    ].join(" ");
}

export default function ReportDetails({
    reportId,
    refreshKey
}: Props) {

    const [report, setReport] =
        useState<Report | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {

        let cancelled = false;

        async function loadReport() {

            setLoading(true);
            setError("");

            try {

                const { data, error } =
                    await supabase.rpc(
                        "get_report_details",
                        {
                            p_report_id: reportId
                        }
                    );

                if (error) {
                    throw new Error(error.message);
                }

                if (!cancelled) {
                    setReport(data as Report);
                }

            } catch (error) {

                if (!cancelled) {

                    setError(
                        error instanceof Error
                            ? error.message
                            : "Не удалось загрузить рапорт"
                    );

                }

            } finally {

                if (!cancelled) {
                    setLoading(false);
                }

            }

        }

        loadReport();

        return () => {
            cancelled = true;
        };

    }, [reportId, refreshKey]);

    if (loading) {
        return (
            <div className="panel">
                Загрузка документа...
            </div>
        );
    }

    if (error || !report) {
        return (
            <div className="report-error">
                {error || "Рапорт не найден"}
            </div>
        );
    }

    const recipients = Array.isArray(report.recipients)
        ? report.recipients
        : [];

    return (

        <div className="report-details">

            <div className="report-details-top">

                <span
                    className={
                        "report-status " +
                        (
                            statusClasses[report.status] ||
                            "withdrawn"
                        )
                    }
                >
                    {report.status}
                </span>

                <span className="report-hint">
                    Редакция № {report.revision_number}
                </span>

            </div>

            <div className="report-details-meta">

                <div>
                    <span>Категория</span>
                    <strong>
                        {report.category_name}
                    </strong>
                </div>

                <div>
                    <span>Дата регистрации</span>
                    <strong>
                        {formatDate(report.submitted_at, true)}
                    </strong>
                </div>

                <div>
                    <span>Последнее изменение</span>
                    <strong>
                        {formatDate(report.updated_at, true)}
                    </strong>
                </div>

            </div>

            <div className="report-paper">

                <div className="report-paper-meta">
                    РЕГ. № {report.report_number}
                </div>

                <div className="report-paper-address">

                    {recipients.length > 0 ? (

                        recipients.map((recipient, index) => (

                            <div
                                key={recipient.code || index}
                            >

                                {recipient.recipient_type === "copy"
                                    ? "Копия: "
                                    : ""}

                                {recipient.position ||
                                    recipient.position_title ||
                                    "Адресат не указан"}

                                {recipient.rank && (
                                    <>
                                        <br />
                                        {recipient.rank}
                                    </>
                                )}

                                {recipient.full_name && (
                                    <>
                                        <br />
                                        {shortName(
                                            recipient.full_name
                                        )}
                                    </>
                                )}

                            </div>

                        ))

                    ) : (

                        <div>
                            Командиру 101-го гвардейского
                            мотострелкового полка
                        </div>

                    )}

                    <div className="report-paper-author">

                        От: {report.author_position ||
                            "Должность не указана"}

                        {report.author_unit && (
                            <>
                                <br />
                                {report.author_unit}
                            </>
                        )}

                        {report.author_rank && (
                            <>
                                <br />
                                {report.author_rank}
                            </>
                        )}

                        <br />

                        {shortName(report.author_full_name)}

                    </div>

                </div>

                <h2>РАПОРТ</h2>

                <h4 className="report-paper-title">
                    {report.title}
                </h4>

                <div className="report-paper-content">
                    {report.content}
                </div>

                <div className="report-paper-footer">

                    <span>
                        {formatDate(report.submitted_at)}
                    </span>

                    <i>
                        {shortName(report.author_full_name)}
                    </i>

                </div>

            </div>

            {report.reviewer_name && (

                <div className="report-reviewer-panel">

                    <h3>Рассматривающее должностное лицо</h3>

                    <div className="report-reviewer-grid">

                        <div>

                            <span>ФИО / имя пользователя</span>

                            <strong>
                                {report.reviewer_name}
                            </strong>

                        </div>

                        <div>

                            <span>Воинское звание</span>

                            <strong>
                                {report.reviewer_rank ||
                                    "Не указано"}
                            </strong>

                        </div>

                        <div>

                            <span>Должность</span>

                            <strong>
                                {report.reviewer_position ||
                                    "Не указана"}
                            </strong>

                        </div>

                        <div>

                            <span>Начало рассмотрения</span>

                            <strong>
                                {formatDate(
                                    report.review_started_at,
                                    true
                                )}
                            </strong>

                        </div>

                    </div>

                </div>

            )}

            {report.resolution && (

                <div className="report-detail-resolution">

                    <h3>Резолюция командования</h3>

                    <div
                        className={
                            "report-resolution-status " +
                            (
                                statusClasses[report.status] ||
                                "withdrawn"
                            )
                        }
                    >
                        {report.status.toUpperCase()}
                    </div>

                    <p>{report.resolution}</p>

                    <div className="report-resolution-footer">

                        <span>
                            Рассмотрел: {
                                report.reviewer_name ||
                                "Не указано"
                            }
                        </span>

                        <span>
                            Дата рассмотрения: {
                                formatDate(
                                    report.reviewed_at,
                                    true
                                )
                            }
                        </span>

                    </div>

                </div>

            )}

            <ReportHistory
                reportId={report.id}
                refreshKey={report.updated_at}
            />

        </div>

    );
}