"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import ReportLifecycleDialog from "./ReportLifecycleDialog";
import ReportDetails from "./ReportDetails";

type Props = {
    role: string;
    archive?: boolean;
};

type Report = {
    id: string;
    report_number: string;
    category_id: number;
    author_id: string;
    author_full_name: string;
    author_rank: string | null;
    author_unit: string | null;
    author_position: string | null;
    title: string;
    content: string;
    status: string;
    reviewer_id: string | null;
    resolution: string | null;
    submitted_at: string;
    updated_at: string;
    revision_number: number;
};

type Category = {
    id: number;
    code: string;
    name: string;
};

const activeStatuses = [
    "Подан",
    "На рассмотрении",
    "Возвращён на доработку"
];

const archiveStatuses = [
    "Одобрен",
    "Отклонён",
    "Принят к сведению",
    "Отозван"
];

function formatDate(value: string) {
    return new Date(value).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function getStatusClass(status: string) {

    const classes: Record<string, string> = {
        "Подан": "submitted",
        "На рассмотрении": "reviewing",
        "Одобрен": "approved",
        "Отклонён": "rejected",
        "Возвращён на доработку": "revision",
        "Принят к сведению": "acknowledged",
        "Отозван": "withdrawn"
    };

    return classes[status] || "withdrawn";
}

export default function CommandReports({
    role,
    archive = false
}: Props) {

    const [marked, setMarked] = useState<string[]>([]);
    const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
    const [deleteNotice, setDeleteNotice] = useState("");
    const [reports, setReports] = useState<Report[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);

    const [userId, setUserId] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [search, setSearch] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [unitFilter, setUnitFilter] = useState("");
    const [sortBy, setSortBy] = useState("newest");

    const [selectedId, setSelectedId] =
        useState<string | null>(null);

    const [decision, setDecision] = useState("");
    const [resolution, setResolution] = useState("");
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState("");
    const [success, setSuccess] = useState("");

    const canReview =
        role === "admin" || role === "officer";

    async function loadReports() {

        setMarked([]);
        setLoading(true);
        setError("");

        try {

            const {
                data: { user },
                error: authError
            } = await supabase.auth.getUser();

            if (authError || !user) {
                throw new Error("Необходима авторизация");
            }

            setUserId(user.id);

            const [reportsResult, categoriesResult] =
                await Promise.all([

                    supabase
                        .from("reports")
                        .select("*")
                        .is("deleted_at", null)
                        .order("submitted_at", {
                            ascending: false
                        }),

                    supabase
                        .from("report_categories")
                        .select("id, code, name")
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

        if (canReview) {
            loadReports();
        }

    }, [canReview]);

    useEffect(() => {

        if (!selectedId) return;

        function handleEscape(event: KeyboardEvent) {

            if (event.key === "Escape" && !saving) {
                setSelectedId(null);
            }
        }

        window.addEventListener("keydown", handleEscape);

        return () => {
            window.removeEventListener(
                "keydown",
                handleEscape
            );
        };

    }, [selectedId, saving]);

    useEffect(() => { setMarked([]); }, [search, categoryFilter, statusFilter, unitFilter, sortBy, archive, role]);

    const selectedReport = reports.find(
        report => report.id === selectedId
    );

    const selectedCategory = categories.find(
        category =>
            category.id === selectedReport?.category_id
    );

    const availableStatuses = archive
        ? archiveStatuses
        : activeStatuses;

    const visibleReports = reports.filter(
        report => availableStatuses.includes(report.status)
    );

    const units = Array.from(
        new Set(
            visibleReports
                .map(report => report.author_unit)
                .filter(
                    (unit): unit is string => Boolean(unit)
                )
        )
    ).sort();

    const filteredReports = visibleReports
        .filter(report => {

            const query = search.trim().toLowerCase();

            const searchable = [
                report.report_number,
                report.title,
                report.content,
                report.author_full_name,
                report.author_rank,
                report.author_unit,
                report.author_position
            ].filter(Boolean).join(" ").toLowerCase();

            return (
                (!query || searchable.includes(query)) &&
                (!statusFilter ||
                    report.status === statusFilter) &&
                (!categoryFilter ||
                    String(report.category_id) === categoryFilter) &&
                (!unitFilter ||
                    report.author_unit === unitFilter)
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

    const isOwnReport =
        selectedReport?.author_id === userId;

    const canTake =
        canReview &&
        !archive &&
        !isOwnReport &&
        selectedReport?.status === "Подан";

    const canDecide =
        canReview &&
        !archive &&
        !isOwnReport &&
        selectedReport?.status === "На рассмотрении" &&
        (
            selectedReport.reviewer_id === userId ||
            role === "admin"
        );

    const decisions =
        selectedCategory?.code === "completed_work"
            ? [
                "Принят к сведению",
                "Отклонён",
                "Возвращён на доработку"
            ]
            : selectedCategory?.code === "free_form"
                ? [
                    "Одобрен",
                    "Отклонён",
                    "Возвращён на доработку",
                    "Принят к сведению"
                ]
                : [
                    "Одобрен",
                    "Отклонён",
                    "Возвращён на доработку"
                ];

    function openReport(id: string) {

        setSelectedId(id);
        setDecision("");
        setResolution("");
        setActionError("");
        setSuccess("");

    }

    function resetFilters() {

        setSearch("");
        setCategoryFilter("");
        setStatusFilter("");
        setUnitFilter("");
        setSortBy("newest");

    }

    async function takeReport() {

        if (!selectedId || !canTake || saving) return;

        if (!window.confirm(
            "Принять рапорт на рассмотрение?"
        )) return;

        setSaving(true);
        setActionError("");
        setSuccess("");

        try {

            const { error } = await supabase.rpc(
                "take_report",
                {
                    p_report_id: selectedId
                }
            );

            if (error) {
                throw new Error(error.message);
            }

            setSuccess(
                "Рапорт принят на рассмотрение."
            );

            await loadReports();

        } catch (error) {

            setActionError(
                error instanceof Error
                    ? error.message
                    : "Не удалось принять рапорт"
            );

        } finally {

            setSaving(false);

        }
    }

    async function reviewReport() {

        if (!selectedId || !canDecide || saving) return;

        if (!decision) {

            setActionError("Выберите решение");
            return;

        }

        if (!resolution.trim()) {

            setActionError("Укажите резолюцию");
            return;

        }

        const message =
            selectedCategory?.code === "kmb" &&
            decision === "Одобрен"
                ? "Одобрить рапорт и зачислить военнослужащего на КМБ?"
                : "Подтвердить решение по рапорту?";

        if (!window.confirm(message)) return;

        setSaving(true);
        setActionError("");
        setSuccess("");

        try {

            const { error } = await supabase.rpc(
                "review_report",
                {
                    p_report_id: selectedId,
                    p_decision: decision,
                    p_resolution: resolution.trim()
                }
            );

            if (error) {
                throw new Error(error.message);
            }

            setDecision("");
            setResolution("");

            setSuccess(
                "Решение по рапорту успешно сохранено."
            );

            await loadReports();

        } catch (error) {

            setActionError(
                error instanceof Error
                    ? error.message
                    : "Не удалось сохранить решение"
            );

        } finally {

            setSaving(false);

        }
    }

    if (!canReview) {

        return (
            <div className="panel">
                <h2>Доступ ограничен</h2>
                <p>
                    Раздел доступен только
                    администраторам и офицерам.
                </p>
            </div>
        );
    }

    return (

        <div className="command-reports">

            <div className="training-heading">

                <div className="eyebrow">
                    АДМИНИСТРАТИВНОЕ УПРАВЛЕНИЕ
                </div>

                <h1>
                    {archive
                        ? "Архив рапортов"
                        : "Реестр рапортов"}
                </h1>

                <p>
                    {archive
                        ? "Завершённые и отозванные рапорты личного состава."
                        : "Регистрация и рассмотрение рапортов личного состава полка."}
                </p>

            </div>

            <div className="report-form-panel report-fields">

                <div className="command-report-filters">

                    <label>
                        Поиск

                        <input
                            value={search}
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                            placeholder="ФИО, номер, содержание..."
                        />
                    </label>

                    <label>
                        Категория

                        <select
                            value={categoryFilter}
                            onChange={event =>
                                setCategoryFilter(event.target.value)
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
                        Подразделение

                        <select
                            value={unitFilter}
                            onChange={event =>
                                setUnitFilter(event.target.value)
                            }
                        >
                            <option value="">
                                Все подразделения
                            </option>

                            {units.map(unit => (
                                <option key={unit} value={unit}>
                                    {unit}
                                </option>
                            ))}

                        </select>
                    </label>

                    <label>
                        Статус

                        <select
                            value={statusFilter}
                            onChange={event =>
                                setStatusFilter(event.target.value)
                            }
                        >
                            <option value="">
                                Все статусы
                            </option>

                            {availableStatuses.map(status => (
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
                        disabled={loading || saving}
                        onClick={loadReports}
                    >
                        Обновить
                    </button>

                </div>

            </div>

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

                    {role === "admin" && <div className="orders-actions ol-toolbar">
                        <button type="button" className="report-secondary-button" disabled={!filteredReports.length} onClick={() => setMarked(marked.length ? [] : filteredReports.slice(0,500).map(r => r.id))}>{marked.length ? "Снять выбор" : "Выбрать до 500"}</button>
                        <button type="button" className="ol-danger" disabled={!marked.length} onClick={() => setDeleteIds([...marked])}>Удалить ({marked.length})</button>
                    </div>}
                    {deleteNotice && <p role="status" className="report-success">{deleteNotice}</p>}
                    {filteredReports.length === 0 ? (

                        <div className="report-empty">

                            <div className="report-empty-icon">
                                ▤
                            </div>

                            <h3>Рапорты не найдены</h3>

                            <p>
                                В данном разделе пока нет
                                подходящих рапортов.
                            </p>

                        </div>

                    ) : (

                        <div className="report-list">

                            {filteredReports.map(report => (

                                <div
                                    className="report-list-card"
                                    key={report.id}
                                >

                                    {role === "admin" && <label className="ol-check"><input type="checkbox" checked={marked.includes(report.id)} disabled={marked.length >= 500 && !marked.includes(report.id)} onChange={e => setMarked(s => e.target.checked ? [...s, report.id] : s.filter(id => id !== report.id))}/> Выбрать рапорт</label>}
                                    <div className="report-card-top">

                                        <span className="report-number">
                                            {report.report_number}
                                        </span>

                                        <span
                                            className={
                                                "report-status " +
                                                getStatusClass(report.status)
                                            }
                                        >
                                            {report.status}
                                        </span>

                                    </div>

                                    <h3>{report.title}</h3>

                                    <div className="command-report-author">

                                        <strong>
                                            {report.author_full_name}
                                        </strong>

                                        <span>
                                            {[
                                                report.author_rank,
                                                report.author_unit,
                                                report.author_position
                                            ].filter(Boolean).join(" · ")}
                                        </span>

                                    </div>

                                    <div className="report-card-meta">

                                        <span>
                                            Подан: {
                                                formatDate(report.submitted_at)
                                            }
                                        </span>

                                        <span>
                                            Редакция № {
                                                report.revision_number
                                            }
                                        </span>

                                        {report.author_id === userId && (
                                            <span>Ваш рапорт</span>
                                        )}

                                    </div>

                                    <p className="report-card-content">
                                        {report.content}
                                    </p>

                                    {report.resolution && (

                                        <div className="report-card-resolution">

                                            <span>
                                                Резолюция командования
                                            </span>

                                            <p>{report.resolution}</p>

                                        </div>

                                    )}

                                    <div className="report-card-bottom">

                                        <span>
                                            Обновлён: {
                                                formatDate(report.updated_at)
                                            }
                                        </span>

                                        <button
                                            type="button"
                                            className="report-secondary-button"
                                            onClick={() =>
                                                openReport(report.id)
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

            {role === "admin" && deleteIds && <ReportLifecycleDialog ids={deleteIds} onClose={() => setDeleteIds(null)} onDone={count => { setDeleteIds(null); setSelectedId(null); setDeleteNotice(`Удалено рапортов: ${count}`); void loadReports(); }} />}
            {selectedReport && (

                <div
                    className="report-preview-overlay"
                    onClick={() => {
                        if (!saving) setSelectedId(null);
                    }}
                >

                    <div
                        className="report-preview-modal"
                        onClick={event => event.stopPropagation()}
                    >

                        <div className="report-preview-header">

                            <h2>
                                Рапорт № {
                                    selectedReport.report_number
                                }
                            </h2>

                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => setSelectedId(null)}
                            >
                                ×
                            </button>

                        </div>

                        <ReportDetails
                            reportId={selectedReport.id}
                            refreshKey={selectedReport.updated_at}
                        />

                        {isOwnReport && (

                            <div className="report-info command-report-notice">

                                Вы не можете рассматривать
                                собственный рапорт.

                            </div>

                        )}

                        {canTake && (

                            <div className="report-form-actions">

                                <button
                                    type="button"
                                    className="report-primary-button"
                                    disabled={saving}
                                    onClick={takeReport}
                                >
                                    {saving
                                        ? "Обработка..."
                                        : "Принять на рассмотрение"}
                                </button>

                            </div>

                        )}

                        {canDecide && (

                            <fieldset
                                className="report-form-panel report-fields command-review-panel"
                                disabled={saving}
                            >

                                <h3>Рассмотрение рапорта</h3>

                                <label>

                                    Решение *

                                    <select
                                        value={decision}
                                        onChange={event =>
                                            setDecision(event.target.value)
                                        }
                                    >

                                        <option value="">
                                            Выберите решение
                                        </option>

                                        {decisions.map(item => (
                                            <option key={item} value={item}>
                                                {item}
                                            </option>
                                        ))}

                                    </select>

                                </label>

                                <label>

                                    Резолюция *

                                    <textarea
                                        rows={5}
                                        maxLength={5000}
                                        value={resolution}
                                        onChange={event =>
                                            setResolution(event.target.value)
                                        }
                                        placeholder="Укажите решение командования..."
                                    />

                                </label>

                                {selectedCategory?.code === "kmb" &&
                                    decision === "Одобрен" && (

                                    <div className="report-info">

                                        Военнослужащий будет автоматически
                                        зачислен в реестр курсантов.

                                    </div>

                                )}

                                <button
                                    type="button"
                                    className="report-primary-button"
                                    disabled={
                                        saving ||
                                        !decision ||
                                        !resolution.trim()
                                    }
                                    onClick={reviewReport}
                                >
                                    {saving
                                        ? "Сохранение..."
                                        : "Сохранить решение"}
                                </button>

                            </fieldset>

                        )}

                        {!isOwnReport &&
                            selectedReport.status === "На рассмотрении" &&
                            !canDecide && (

                            <div className="report-info command-report-notice">

                                Рапорт рассматривается
                                другим должностным лицом.

                            </div>

                        )}

                        {actionError && (

                            <div className="report-error">
                                {actionError}
                            </div>

                        )}

                        {success && (

                            <div className="report-success">
                                {success}
                            </div>

                        )}

                        <div className="report-form-actions">

                            <button
                                type="button"
                                className="report-secondary-button"
                                disabled={saving}
                                onClick={() => setSelectedId(null)}
                            >
                                Закрыть
                            </button>

                        </div>

                    </div>

                </div>

            )}

        </div>

    );
}