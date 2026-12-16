
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import OrderDetails from "./OrderDetails";
import OrderEditor from "./OrderEditor";
import OrderLifecycleDialog from "./OrderLifecycleDialog";

const orderTypes = [
    "По личному составу",
    "О назначении на должность",
    "О присвоении воинского звания",
    "О награждении",
    "О дисциплинарном взыскании",
    "По строевой части",
    "По боевой подготовке",
    "По основной деятельности",
    "Прочее"
];

const filterOrderTypes = [
    "Об окончании обучения",
    ...orderTypes
];

const initialForm = {
    order_number: "",
    order_type: "",
    order_date: "",
    discord_url: "",
    issued_by: "",
    title: "",
    summary: "",
    notes: ""
};

type Order = {
    id: string;
    order_number: string;
    order_type: string;
    order_date: string;
    discord_url: string | null;
    source: string;
    issued_by: string;
    registered_by: string;
    title: string | null;
    summary: string | null;
    notes: string | null;
    status: string;
    created_at: string;
    cancelled_at: string | null;
    cancelled_by: string | null;
    cancellation_reason: string | null;
};

export default function Orders({ role }: { role: string }) {
    const [marked, setMarked] = useState<string[]>([]);
    const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
    const [tab, setTab] = useState("registry");
    const [mode, setMode] = useState("portal");
    const [sourceFilter, setSourceFilter] = useState("all");
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [, setShowForm] = useState(false);
    const [form, setForm] = useState(initialForm);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState("");
    const [success, setSuccess] = useState("");
    const [selectedOrderId, setSelectedOrderId] =
    useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [filtersOpen, setFiltersOpen] = useState(false);
const [categoryFilter, setCategoryFilter] = useState("all");
const [statusFilter, setStatusFilter] = useState("all");
const [dateFrom, setDateFrom] = useState("");
const [dateTo, setDateTo] = useState("");
const [sortBy, setSortBy] = useState("order_date_desc");

const canRegister = ["admin", "officer"].includes(role);

    const canView = true;
    const isGuest = !role;

    async function loadOrders() {
        setLoading(true);
        setError("");

        try {
            const all: Order[] = [];
            if (isGuest) {
                for (let offset = 0; ; offset += 100) {
                    const { data, error } = await supabase.from("public_orders_registry").select("*").order("order_date", { ascending: false }).order("id").range(offset, offset + 99);
                    if (error) throw error;
                    all.push(...(data || []).map(o => ({ ...o, created_at: o.published_at || o.order_date, discord_url: null, registered_by: "", summary: null, notes: null, cancelled_at: null, cancelled_by: null, cancellation_reason: null })));
                    if (!data || data.length < 100) break;
                }
                setOrders(all);
                return;
            }
            for (let page = 1; ; page++) {
                const { data, error } = await supabase.rpc("get_orders_registry", {p_page: page, p_page_size: 100, p_search: search.trim() || null});
                if (error) throw error;
                all.push(...(data.items || []));
                if (!data.pagination.has_next) break;
            }
            setOrders(all);
        } catch (e) {
            setError((e as {message?: string}).message || "Ошибка загрузки");
            setOrders([]);
        }

        setLoading(false);
    }

    useEffect(() => {
        if (canView) {
            loadOrders();
        } else {
            setLoading(false);
        }
    }, [canView, search]);

    useEffect(() => { setMarked([]); }, [search, sourceFilter, categoryFilter, statusFilter, dateFrom, dateTo, tab]);

    function updateForm(
    field: keyof typeof initialForm,
    value: string
) {
    setForm(previous => ({
        ...previous,
        [field]: value
    }));

    setFormError("");
}

function closeForm() {
    if (saving) return;

    setShowForm(false);
    setForm(initialForm);
    setFormError("");
}

async function registerOrder() {
    if (!canRegister || saving) return;

    setFormError("");
    setSuccess("");

    if (
        !form.order_number.trim() ||
        !form.order_type ||
        !form.order_date ||
        !form.discord_url.trim() ||
        !form.issued_by.trim() ||
        !form.title.trim()
    ) {
        setFormError(
            "Заполните все обязательные поля."
        );
        return;
    }

    const discordPattern =
        /^https:\/\/discord\.com\/channels\/\d+\/\d+\/\d+$/;

    if (!discordPattern.test(form.discord_url.trim())) {
        setFormError(
            "Укажите корректную ссылку на сообщение Discord."
        );
        return;
    }

    if (!window.confirm(
        `Зарегистрировать приказ № ${form.order_number}?`
    )) {
        return;
    }

    setSaving(true);

    try {
        const { error } = await supabase.rpc(
            "register_order",
            {
                p_order_number: form.order_number.trim(),
                p_order_type: form.order_type,
                p_order_date: form.order_date,
                p_discord_url: form.discord_url.trim(),
                p_issued_by: form.issued_by.trim(),
                p_title: form.title.trim(),
                p_summary: form.summary.trim() || null,
                p_notes: form.notes.trim() || null
            }
        );

        if (error) {
            setFormError(error.message);
            return;
        }

        setSuccess(
            `Приказ № ${form.order_number} успешно зарегистрирован.`
        );

        setForm(initialForm);
        setShowForm(false);

        await loadOrders();

    } catch {
        setFormError(
            "Не удалось выполнить регистрацию приказа."
        );
    } finally {
        setSaving(false);
    }
}

    function formatDate(value: string) {
        return new Date(value + "T00:00:00")
            .toLocaleDateString("ru-RU");
    }

    function getTitle(order: Order) {
        if (order.title?.trim()) {
            return order.title;
        }

        if (order.order_type === "Об окончании обучения") {
            return "Об окончании обучения курсантов";
        }

        return order.order_type;
    }




const filteredOrders = orders
    .filter(order => {
        const matchesSearch = true;

        const matchesCategory =
            categoryFilter === "all" ||
            order.order_type === categoryFilter || (categoryFilter === "О выпуске с КМБ" && order.order_type === "Об окончании обучения");

        const matchesStatus =
            statusFilter === "all" ||
            order.status === statusFilter;

        const matchesDateFrom =
            !dateFrom ||
            order.order_date >= dateFrom;

        const matchesDateTo =
            !dateTo ||
            order.order_date <= dateTo;

        return (
            matchesSearch && (sourceFilter === "all" || order.source === sourceFilter) &&
            matchesCategory &&
            matchesStatus &&
            matchesDateFrom &&
            matchesDateTo
        );
    })
    .sort((a, b) => {
        switch (sortBy) {
            case "order_date_asc":
                return (
                    a.order_date.localeCompare(b.order_date) ||
                    Date.parse(a.created_at) -
                    Date.parse(b.created_at)
                );

            case "created_at_desc":
                return (
                    Date.parse(b.created_at) -
                    Date.parse(a.created_at)
                );

            case "created_at_asc":
                return (
                    Date.parse(a.created_at) -
                    Date.parse(b.created_at)
                );

            case "number_asc":
                return a.order_number.localeCompare(
                    b.order_number,
                    "ru",
                    { numeric: true }
                );

            case "number_desc":
                return b.order_number.localeCompare(
                    a.order_number,
                    "ru",
                    { numeric: true }
                );

            case "order_date_desc":
            default:
                return (
                    b.order_date.localeCompare(a.order_date) ||
                    Date.parse(b.created_at) -
                    Date.parse(a.created_at)
                );
        }
    });

const activeFilterCount = [sourceFilter !== "all", categoryFilter !== "all", statusFilter !== "all", dateFrom !== "", dateTo !== "", sortBy !== "order_date_desc"].filter(Boolean).length;

const hasActiveFilters =
    sourceFilter !== "all" || search.trim() !== "" ||
    categoryFilter !== "all" ||
    statusFilter !== "all" ||
    dateFrom !== "" ||
    dateTo !== "" ||
    sortBy !== "order_date_desc";

function resetFilters() {
    setSearch("");
    setSourceFilter("all");
    setCategoryFilter("all");
    setStatusFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortBy("order_date_desc");
}


    if (!canView) {
        return (
            <div className="panel">
                <h2>Доступ ограничен</h2>
                <p>
                    У вас недостаточно полномочий
                    для просмотра реестра приказов.
                </p>
            </div>
        );
    }

    return (
        <div className="orders-module portal-enter" key={`${tab}:${mode}`}>

            <div className="training-heading">
                <div className="eyebrow">
                    ДОКУМЕНТООБОРОТ ПОЛКА
                </div>

                <h1>Приказы</h1>

                <p>
                    Единая система регистрации и учёта
                    приказов командования 101-го
                    гвардейского мотострелкового полка.
                </p>
                
            </div>

            <div className="orders-actions" style={{marginBottom: 20}}>
                {canRegister && <button className={tab === "create" ? "orders-create" : "orders-refresh"} onClick={() => setTab("create")}>Создание приказа</button>}
                <button className={tab === "registry" ? "orders-create" : "orders-refresh"} onClick={() => {setTab("registry"); void loadOrders();}}>Реестр приказов</button>
            </div>
            {tab === "create" && canRegister ? <>
                <div className="orders-actions" style={{marginBottom: 20}}>
                    <button className={mode === "portal" ? "orders-create" : "orders-refresh"} onClick={() => setMode("portal")}>Создать на портале</button>
                    <button className={mode === "discord" ? "orders-create" : "orders-refresh"} onClick={() => {setMode("discord"); setShowForm(true);}}>Регистрация из Discord</button>
                </div>
                {mode === "portal" && <OrderEditor onPublished={() => {setTab("registry"); void loadOrders();}} />}
            </> : null}
            {tab === "registry" && <>            <div className="orders-toolbar">
    <h2 className="section-title">
        Журнал приказов
    </h2>

    <div className="orders-actions">
        {role === "admin" && <><button className="orders-refresh" disabled={loading || !!error || !filteredOrders.length} onClick={() => setMarked(marked.length ? [] : filteredOrders.slice(0,500).map(o=>o.id))}>{marked.length ? "Снять выбор" : "Выбрать до 500"}</button><button className="ol-danger" disabled={loading || !!error || !marked.length} onClick={() => setDeleteIds([...marked])}>Удалить ({marked.length})</button></>}
        <button
            className="orders-refresh"
            onClick={loadOrders}
            disabled={loading || saving}
        >
            {loading ? "Загрузка..." : "↻ Обновить"}
        </button>

    </div>
</div>


</>}
{success && (
    <div className="orders-success">
        ✓ {success}
    </div>
)}

{tab === "create" && mode === "discord" && canRegister && (
    <div className="order-form">

        <div className="order-form-heading">
            <div className="eyebrow">
                РЕГИСТРАЦИЯ ДОКУМЕНТА
            </div>

            <h2>Регистрация нового приказа</h2>

            <p>
                Внесение ранее опубликованного
                приказа в единый реестр полка.
            </p>
        </div>

        <form
            onSubmit={event => {
                event.preventDefault();
                registerOrder();
            }}
        >
            <fieldset disabled={saving}
                className="order-form-fields">

                <div className="order-form-grid">

                    <div className="order-field">
                        <label>Номер приказа *</label>
                        <input
                            required
                            value={form.order_number}
                            placeholder="Например, 101-001"
                            onChange={event =>
                                updateForm(
                                    "order_number",
                                    event.target.value
                                )
                            }
                        />
                    </div>

                    <div className="order-field">
                        <label>Дата приказа *</label>
                        <input
                            required
                            type="date"
                            value={form.order_date}
                            onChange={event =>
                                updateForm(
                                    "order_date",
                                    event.target.value
                                )
                            }
                        />
                    </div>

                    <div className="order-field order-field-full">
                        <label>Категория приказа *</label>

                        <select
                            required
                            value={form.order_type}
                            onChange={event =>
                                updateForm(
                                    "order_type",
                                    event.target.value
                                )
                            }
                        >
                            <option value="">
                                Выберите категорию
                            </option>

                            {orderTypes.map(type => (
                                <option key={type} value={type}>
                                    {type}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="order-field order-field-full">
                        <label>Заголовок приказа *</label>
                        <input
                            required
                            value={form.title}
                            placeholder="О назначении на должность..."
                            onChange={event =>
                                updateForm(
                                    "title",
                                    event.target.value
                                )
                            }
                        />
                    </div>

                    <div className="order-field order-field-full">
                        <label>Должностное лицо *</label>
                        <input
                            required
                            value={form.issued_by}
                            placeholder="Звание, должность, ФИО"
                            onChange={event =>
                                updateForm(
                                    "issued_by",
                                    event.target.value
                                )
                            }
                        />
                    </div>

                    <div className="order-field order-field-full">
                        <label>Ссылка на сообщение Discord *</label>
                        <input
                            required
                            type="url"
                            value={form.discord_url}
                            placeholder="https://discord.com/channels/..."
                            onChange={event =>
                                updateForm(
                                    "discord_url",
                                    event.target.value
                                )
                            }
                        />
                    </div>

                    <div className="order-field order-field-full">
                        <label>Краткое содержание</label>
                        <textarea
                            rows={4}
                            value={form.summary}
                            placeholder="Основные положения приказа..."
                            onChange={event =>
                                updateForm(
                                    "summary",
                                    event.target.value
                                )
                            }
                        />
                    </div>

                    <div className="order-field order-field-full">
                        <label>Служебные примечания</label>
                        <textarea
                            rows={3}
                            value={form.notes}
                            placeholder="Дополнительная информация..."
                            onChange={event =>
                                updateForm(
                                    "notes",
                                    event.target.value
                                )
                            }
                        />
                    </div>

                </div>

                <div className="order-form-notice">
                    <strong>Обратите внимание</strong>

                    <p>
                        Приказы об окончании обучения
                        регистрируются исключительно
                        через учебную часть.
                    </p>

                    <p>
                        Регистрация приказа не изменяет
                        автоматически звания, должности
                        или другие сведения личного состава.
                    </p>
                </div>

                {formError && (
                    <div className="orders-error" role="alert">
                        {formError}
                    </div>
                )}

                <div className="order-form-actions">
                    <button
                        type="button"
                        className="orders-cancel"
                        onClick={closeForm}
                        disabled={saving}
                    >
                        Отмена
                    </button>

                    <button
                        type="submit"
                        className="orders-create"
                        disabled={saving}
                    >
                        {saving
                            ? "Регистрация..."
                            : "Зарегистрировать приказ"}
                    </button>
                </div>

            </fieldset>
        </form>
    </div>
)}


{tab === "registry" && <>
<div className="orders-filters" style={{ padding: 16 }}>
    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div className="order-field" style={{ flex: "1 1 240px", minWidth: 0 }}>
            <input
                type="search"
                aria-label="Поиск приказов"
                value={search}
                placeholder="Номер, заголовок, должностное лицо..."
                onChange={event => setSearch(event.target.value)}
            />
        </div>
        <button
            type="button"
            className="orders-refresh"
            aria-expanded={filtersOpen}
            aria-controls="orders-advanced-filters"
            onClick={() => setFiltersOpen(open => !open)}
        >
            {filtersOpen ? "Свернуть фильтры" : "Фильтры"}
            {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            {filtersOpen ? " ▴" : " ▾"}
        </button>
    </div>

    <div id="orders-advanced-filters" hidden={!filtersOpen}>
    {filtersOpen && <div className="orders-filter-grid" style={{ marginTop: 16 }}>

        <div className="order-field">
            <label>Категория приказа</label>

            <select
                value={categoryFilter}
                onChange={event =>
                    setCategoryFilter(event.target.value)
                }
            >
                <option value="all">
                    Все категории
                </option>

                {Array.from(new Set([...filterOrderTypes, ...orders.map(o => o.order_type), "О выпуске с КМБ"])).map(type => (
                    <option key={type} value={type}>
                        {type}
                    </option>
                ))}
            </select>
        </div>

        <div className="order-field">
            <label>Статус приказа</label>

            <select
                value={statusFilter}
                onChange={event =>
                    setStatusFilter(event.target.value)
                }
            >
                <option value="all">Все статусы</option>
                <option value="Действует">Действует</option>
                <option value="Аннулирован">
                    Аннулирован
                </option>
            </select>
        </div>

        <div className="order-field"><label>Источник</label><select value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}><option value="all">Все источники</option><option value="portal">Портал</option><option value="discord">Discord</option></select></div>
        <div className="order-field">
            <label>Дата издания — от</label>

            <input
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={event =>
                    setDateFrom(event.target.value)
                }
            />
        </div>

        <div className="order-field">
            <label>Дата издания — до</label>

            <input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={event =>
                    setDateTo(event.target.value)
                }
            />
        </div>

        <div className="order-field order-field-full">
            <label>Сортировка приказов</label>

            <select
                value={sortBy}
                onChange={event =>
                    setSortBy(event.target.value)
                }
            >
                <option value="order_date_desc">
                    По дате приказа — сначала новые
                </option>

                <option value="order_date_asc">
                    По дате приказа — сначала старые
                </option>

                <option value="created_at_desc">
                    По дате регистрации — сначала новые
                </option>

                <option value="created_at_asc">
                    По дате регистрации — сначала старые
                </option>

                <option value="number_asc">
                    По номеру — по возрастанию
                </option>

                <option value="number_desc">
                    По номеру — по убыванию
                </option>
            </select>
        </div>

    </div>}
    </div>

    <div className="orders-filter-footer" style={{ marginTop: 12, paddingTop: 10 }}>

        <div className="orders-result-count">
            Найдено приказов:{" "}
            <strong>
                {loading || error
                    ? "—"
                    : `${filteredOrders.length} из ${orders.length}`}
            </strong>
        </div>

        <button
            type="button"
            className="orders-refresh"
            onClick={resetFilters}
            disabled={!hasActiveFilters}
        >
            Сбросить фильтры
        </button>

    </div>

</div>


            {loading ? (
                <div className="panel">
                    Загрузка реестра приказов...
                </div>
            ) : error ? (
                <div className="panel">
                    <h3>Ошибка загрузки</h3>
                    <p>{error}</p>
                </div>
            ) : filteredOrders.length === 0 ? (
    <div className="panel orders-empty">

        <div className="orders-empty-icon">
            ⌕
        </div>

        <h3>
            {orders.length === 0
                ? "Приказы отсутствуют"
                : "Приказы не найдены"}
        </h3>

        <p>
            {orders.length === 0
                ? "В реестре пока нет зарегистрированных приказов."
                : "Попробуйте изменить параметры поиска или сбросить фильтры."}
        </p>

        {hasActiveFilters && (
            <button
                className="orders-refresh"
                onClick={resetFilters}
            >
                Сбросить фильтры
            </button>
        )}

    </div>
) : (
                <div className="orders-list">
                    {filteredOrders.map(order => (
                        <article
                            className="order-card"
                            key={order.id}
                        >
                            <div className="order-card-header">
                                {role === "admin" && <label className="ol-check"><input type="checkbox" aria-label={`Выбрать приказ ${order.order_number}`} checked={marked.includes(order.id)} disabled={!marked.includes(order.id) && marked.length >= 500} onChange={e=>setMarked(prev=>e.target.checked ? [...prev,order.id] : prev.filter(id=>id!==order.id))}/></label>}

                                <span className="order-number">
                                    Приказ № {order.order_number}
                                </span>

                                <span
                                    className={
                                        order.status === "Действует"
                                            ? "order-status order-active"
                                            : "order-status order-cancelled"
                                    }
                                >
                                    {order.status}
                                </span>

                            </div>

                            <h3 className="order-title">
                                {getTitle(order)}
                            </h3>

                            <div className="order-meta">
                                {order.order_type}
                                {" · "}
                                {formatDate(order.order_date)} · {order.source === "portal" ? "Портал" : "Discord"}
                            </div>

                            {order.summary && (
                                <p className="order-summary">
                                    {order.summary}
                                </p>
                            )}

                            <div className="order-card-footer">
                                <div className="order-author">
                                    <span>Приказ издал</span>
                                    <strong>{order.issued_by}</strong>
                                </div>

                                <div className="order-card-actions">

    <button
        type="button"
        className="order-details-button"
        onClick={() => setSelectedOrderId(order.id)}
    >
        Подробнее
    </button>

    {order.discord_url && <a
        className="order-discord-link"
        href={order.discord_url}
        target="_blank"
        rel="noopener noreferrer"
    >
        Оригинал в Discord ↗
    </a>}

</div>
                            </div>

                                            </article>
                ))}
            </div>
        )}

        </>}
        {role === "admin" && deleteIds && <OrderLifecycleDialog ids={deleteIds} onClose={()=>setDeleteIds(null)} onDone={count=>{setDeleteIds(null);setMarked([]);setSuccess(`Перемещено в корзину: ${count}`);void loadOrders();}}/>}
        {selectedOrderId && (
    <OrderDetails
        orderId={selectedOrderId}
        role={role}
        onClose={() => setSelectedOrderId(null)}
        onUpdated={loadOrders}
    />
)}

    </div>
    );
}