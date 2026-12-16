"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import ReportDetails from "./ReportDetails";
import ReportEdit from "./ReportEdit";
type Report = {
    id: string;
    report_number: string;
    category_id: number;
    title: string;
    content: string;
    status: string;
    submitted_at: string;
    updated_at: string;
    resolution: string | null;
    reviewed_at: string | null;
    revision_number: number;
};
type Category = {
    id: number;
    name: string;
};
const statuses = [
    "Подан",
    "На рассмотрении",
    "Одобрен",
    "Отклонён",
    "Возвращён на доработку",
    "Принят к сведению",
    "Отозван"
];
function formatDate(value: string | null) {
    if (!value) return "—";
    return new Date(value).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}
function getStatusClass(status: string) {
    switch (status) {
        case "Подан":
            return "submitted";
        case "На рассмотрении":
            return "reviewing";
        case "Одобрен":
            return "approved";
        case "Отклонён":
            return "rejected";
        case "Возвращён на доработку":
            return "revision";
        case "Принят к сведению":
            return "acknowledged";
        case "Отозван":
            return "withdrawn";
        default:
            return "withdrawn";
    }
}
export default function MyReports() {
    const [reports, setReports] = useState<Report[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("");
    const [sortBy, setSortBy] = useState("newest");
    const [selectedReport, setSelectedReport] =
        useState<Report | null>(null);
    const [editing, setEditing] = useState(false);
    const [withdrawing, setWithdrawing] = useState(false);
    const [actionError, setActionError] = useState("");
    const [success, setSuccess] = useState("");

    function openReport(report: Report) {
        setActionError("");
        setSuccess("");
        setEditing(false);
        setSelectedReport(report);
    }

    async function withdrawReport() {
        if (!selectedReport || selectedReport.status !== "Подан" || withdrawing) return;
        if (!window.confirm("Отозвать рапорт? Повторно подать этот документ будет нельзя.")) return;
        setWithdrawing(true);
        setActionError("");
        try {
            const { error } = await supabase.rpc("withdraw_report", {
                p_report_id: selectedReport.id
            });
            if (error) throw new Error(error.message);
            setSelectedReport(null);
            setSuccess("Рапорт успешно отозван.");
            await loadReports();
        } catch (e) {
            setActionError(e instanceof Error ? e.message : "Не удалось отозвать рапорт");
        } finally {
            setWithdrawing(false);
        }
    }

    async function loadReports() {
        setLoading(true);
        setError("");
        try {
            const {
                data: { user },
                error: authError
            } = await supabase.auth.getUser();
            if (authError || !user) {
                throw new Error(
                    "Необходима авторизация"
                );
            }
            const [
                reportsResult,
                categoriesResult
            ] = await Promise.all([
                supabase
                    .from("reports")
                    .select(`
                        id,
                        report_number,
                        category_id,
                        title,
                        content,
                        status,
                        submitted_at,
                        updated_at,
                        resolution,
                        reviewed_at,
                        revision_number
                    `)
                    .eq("author_id", user.id)
                    .order("submitted_at", {
                        ascending: false
                    }),
                supabase
                    .from("report_categories")
                    .select("id, name")
                    .order("sort_order")
            ]);
            if (reportsResult.error) {
                throw new Error(
                    reportsResult.error.message
                );
            }
            if (categoriesResult.error) {
                throw new Error(
                    categoriesResult.error.message
                );
            }
            setReports(reportsResult.data || []);
            setCategories(categoriesResult.data || []);
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Не удалось загрузить рапорты"
            );
        } finally {
            setLoading(false);
        }
    }
    useEffect(() => {
        loadReports();
    }, []);
    useEffect(() => {
        if (!selectedReport) return;
        function handleEscape(event: KeyboardEvent) {
            if (event.key === "Escape" && !editing && !withdrawing) {
                setSelectedReport(null);
            }
        }
        window.addEventListener(
            "keydown",
            handleEscape
        );
        return () => {
            window.removeEventListener(
                "keydown",
                handleEscape
            );
        };
    }, [selectedReport, editing, withdrawing]);
    function getCategoryName(id: number) {
        return categories.find(
            category => category.id === id
        )?.name || "Категория недоступна";
    }
    const filteredReports = reports
        .filter(report => {
            const query = search.trim().toLowerCase();
            const matchesSearch =
                !query ||
                report.report_number
                    .toLowerCase()
                    .includes(query) ||
                report.title
                    .toLowerCase()
                    .includes(query) ||
                report.content
                    .toLowerCase()
                    .includes(query);
            const matchesStatus =
                !statusFilter ||
                report.status === statusFilter;
            const matchesCategory =
                !categoryFilter ||
                String(report.category_id) === categoryFilter;
            return (
                matchesSearch &&
                matchesStatus &&
                matchesCategory
            );
        })
        .sort((a, b) => {
            if (sortBy === "oldest") {
                return (
                    new Date(a.submitted_at).getTime() -
                    new Date(b.submitted_at).getTime()
                );
            }
            if (sortBy === "updated") {
                return (
                    new Date(b.updated_at).getTime() -
                    new Date(a.updated_at).getTime()
                );
            }
            return (
                new Date(b.submitted_at).getTime() -
                new Date(a.submitted_at).getTime()
            );
        });
    function resetFilters() {
        setSearch("");
        setStatusFilter("");
        setCategoryFilter("");
        setSortBy("newest");
    }
    return (
        <div className="my-reports">
            <div className="training-heading">
                <div className="eyebrow">
                    ДОКУМЕНТООБОРОТ ПОЛКА
                </div>
                <h1>Мои рапорты</h1>
                <p>
                    Личный реестр поданных рапортов,
                    их текущих статусов и решений
                    командования полка.
                </p>
            </div>
            <div className="report-form-panel report-fields">
                <div className="report-list-filters">
                    <label>
                        Поиск
                        <input
                            value={search}
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                            placeholder="Номер, название, содержание..."
                        />
                    </label>
                    <label>
                        Категория
                        <select
                            value={categoryFilter}
                            onChange={event =>
                                setCategoryFilter(
                                    event.target.value
                                )
                            }
                        >
                            <option value="">
                                Все категории
                            </option>
                            {categories.map(category => (
                                <option
                                    key={category.id}
                                    value={category.id}
                                >
                                    {category.name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Статус
                        <select
                            value={statusFilter}
                            onChange={event =>
                                setStatusFilter(
                                    event.target.value
                                )
                            }
                        >
                            <option value="">
                                Все статусы
                            </option>
                            {statuses.map(status => (
                                <option
                                    key={status}
                                    value={status}
                                >
                                    {status}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Сортировка
                        <select
                            value={sortBy}
                            onChange={event =>
                                setSortBy(event.target.value)
                            }
                        >
                            <option value="newest">
                                Сначала новые
                            </option>
                            <option value="oldest">
                                Сначала старые
                            </option>
                            <option value="updated">
                                Последние изменения
                            </option>
                        </select>
                    </label>
                </div>
                <div className="report-form-actions">
                    <button
                        type="button"
                        className="report-secondary-button"
                        onClick={resetFilters}
                    >
                        Сбросить фильтры
                    </button>
                    <button
                        type="button"
                        className="report-secondary-button"
                        disabled={loading}
                        onClick={loadReports}
                    >
                        Обновить
                    </button>
                </div>
            </div>
            {success && <div className="report-success">{success}</div>}
            {loading ? (
                <div className="panel">
                    Загрузка рапортов...
                </div>
            ) : error ? (
                <div className="report-error">
                    {error}
                </div>
            ) : (
                <>
                    <div className="report-list-count">
                        Найдено рапортов: {filteredReports.length}
                    </div>
                    {filteredReports.length === 0 ? (
                        <div className="report-empty">
                            <div className="report-empty-icon">
                                ▤
                            </div>
                            <h3>
                                {reports.length === 0
                                    ? "У вас пока нет рапортов"
                                    : "Рапорты не найдены"}
                            </h3>
                            <p>
                                {reports.length === 0
                                    ? "Поданные вами рапорты будут отображаться в этом разделе."
                                    : "Попробуйте изменить параметры поиска."}
                            </p>
                        </div>
                    ) : (
                        <div className="report-list">
                            {filteredReports.map(report => (
                                <div
                                    className="report-list-card"
                                    key={report.id}
                                >
                                    <div className="report-card-top">
                                        <span className="report-number">
                                            {report.report_number}
                                        </span>
                                        <span
                                            className={
                                                "report-status " +
                                                getStatusClass(
                                                    report.status
                                                )
                                            }
                                        >
                                            {report.status}
                                        </span>
                                    </div>
                                    <h3>{report.title}</h3>
                                    <div className="report-card-meta">
                                        <span>
                                            {getCategoryName(
                                                report.category_id
                                            )}
                                        </span>
                                        <span>
                                            Подан: {
                                                formatDate(
                                                    report.submitted_at
                                                )
                                            }
                                        </span>
                                        <span>
                                            Редакция № {
                                                report.revision_number
                                            }
                                        </span>
                                    </div>
                                    <p className="report-card-content">
                                        {report.content}
                                    </p>
                                    {report.resolution && (
                                        <div className="report-card-resolution">
                                            <span>
                                                Резолюция командования
                                            </span>
                                            <p>
                                                {report.resolution}
                                            </p>
                                        </div>
                                    )}
                                    <div className="report-card-bottom">
                                        <span>
                                            Обновлён: {
                                                formatDate(
                                                    report.updated_at
                                                )
                                            }
                                        </span>
                                        <button
                                            type="button"
                                            className="report-secondary-button"
                                            onClick={() =>
                                                openReport(report)
                                            }
                                        >
                                            Открыть рапорт →
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}
            {selectedReport && (
                <div className="report-preview-overlay"
                    onClick={() => { if (!editing && !withdrawing) setSelectedReport(null); }}>
                    <div className="report-preview-modal" onClick={event => event.stopPropagation()}>
                        <div className="report-preview-header">
                            <h2>Рапорт № {selectedReport.report_number}</h2>
                            {!editing && <button type="button" disabled={withdrawing}
                                onClick={() => setSelectedReport(null)}>×</button>}
                        </div>
                        {editing ? (
                            <ReportEdit
                                reportId={selectedReport.id}
                                onCancel={() => setEditing(false)}
                                onSaved={async () => {
                                    setEditing(false);
                                    setSelectedReport(null);
                                    setSuccess("Рапорт успешно подан повторно.");
                                    await loadReports();
                                }}
                            />
                        ) : (
                            <>
                                <ReportDetails reportId={selectedReport.id}
                                    refreshKey={selectedReport.updated_at} />
                                {actionError && <div className="report-error">{actionError}</div>}
                                <div className="report-form-actions">
                                    {selectedReport.status === "Подан" && (
                                        <button type="button" className="report-secondary-button"
                                            disabled={withdrawing} onClick={withdrawReport}>
                                            {withdrawing ? "Обработка..." : "Отозвать рапорт"}
                                        </button>
                                    )}
                                    {selectedReport.status === "Возвращён на доработку" && (
                                        <button type="button" className="report-primary-button"
                                            onClick={() => setEditing(true)}>Доработать рапорт</button>
                                    )}
                                    <button type="button" className="report-secondary-button"
                                        disabled={withdrawing} onClick={() => setSelectedReport(null)}>Закрыть</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
