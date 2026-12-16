
"use client";

import OrderPaper from "./OrderPaper";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type OrderDetailsData = {
    order: {
        id: string;
        order_number: string;
        order_type: string;
        order_date: string;
        title: string;
        summary: string | null;
        notes: string | null;
        status: string;
        discord_url: string | null;
        source?: string;
        content?: string;
        basis?: string;
        signer_rank?: string;
        signer_position?: string;
        issued_by: string;
        registered_by_name: string | null;
        created_at: string;
        cancelled_at: string | null;
        cancelled_by_name: string | null;
        cancellation_reason: string | null;
    };
    graduates: {
        enrollment_id: string;
        personnel_id: string;
        full_name: string;
        status: string;
        enrolled_at: string;
        completed_at: string | null;
        exam_score: number | null;
        exam_passed: boolean | null;
        exam_date: string | null;
        attempt_number: number | null;
    }[];
    graduates_count: number;
    personnel?: {id:string;full_name:string;rank_name:string;position_name:string;unit_name:string}[];
    reports?: {id:string;report_number:string;report_title:string}[];
};

type Props = {
    orderId: string;
    role: string;
    onClose: () => void;
    onUpdated: () => Promise<void>;
};

export default function OrderDetails({
    orderId,
    role,
    onClose,
    onUpdated
}: Props) {

    const [data, setData] =
        useState<OrderDetailsData | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [showCancellation, setShowCancellation] =
    useState(false);

const [cancellationReason, setCancellationReason] =
    useState("");

const [cancelling, setCancelling] =
    useState(false);

const [cancellationError, setCancellationError] =
    useState("");

const [cancellationSuccess, setCancellationSuccess] =
    useState("");

const canCancel = ["admin", "officer"].includes(role);

    useEffect(() => {
        let cancelled = false;

        async function loadDetails() {
            setLoading(true);
            setError("");
            setData(null);

            try {
                const { data, error } = await supabase.rpc(
                    "get_order_details",
                    {
                        p_order_id: orderId
                    }
                );

                if (cancelled) return;

                if (error) {
                    setError(error.message);
                } else {
                    setData(data);
                }
            } catch {
                if (!cancelled) {
                    setError(
                        "Не удалось загрузить сведения о приказе."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        loadDetails();

        return () => {
            cancelled = true;
        };

    }, [orderId]);

    useEffect(() => {
        function handleEscape(event: KeyboardEvent) {
            if (event.key === "Escape") {
                onClose();
            }
        }

        document.addEventListener(
            "keydown",
            handleEscape
        );

        return () => {
            document.removeEventListener(
                "keydown",
                handleEscape
            );
        };

    }, [onClose]);

    useEffect(() => {
        const previousOverflow =
            document.body.style.overflow;

        document.body.style.overflow = "hidden";

        return () => {
            document.body.style.overflow =
                previousOverflow;
        };
    }, []);

    function formatDate(value: string | null) {
        if (!value) return "Не указано";

        return new Date(
            value + "T00:00:00"
        ).toLocaleDateString("ru-RU");
    }

    function formatDateTime(value: string | null) {
        if (!value) return "Не указано";

        return new Date(value).toLocaleString(
            "ru-RU",
            {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            }
        );
    }

    const order = data?.order;

const isCancellable =
    canCancel &&
    order?.status === "Действует" &&
    order?.order_type !== "Об окончании обучения" &&
    data?.graduates_count === 0;

async function cancelOrder() {

    if (!order || !isCancellable || cancelling) {
        return;
    }

    setCancellationError("");
    setCancellationSuccess("");

    const reason = cancellationReason.trim();

    if (!reason) {
        setCancellationError(
            "Укажите причину аннулирования."
        );
        return;
    }

    if (reason.length > 2000) {
        setCancellationError(
            "Причина не должна превышать 2000 символов."
        );
        return;
    }

    const confirmed = window.confirm(
        `Вы действительно хотите аннулировать приказ № ${order.order_number}?`
    );

    if (!confirmed) return;

    setCancelling(true);

    try {

        const { error } = await supabase.rpc(
            "cancel_order",
            {
                p_order_id: order.id,
                p_reason: reason
            }
        );

        if (error) {
            setCancellationError(error.message);
            return;
        }

        setShowCancellation(false);
        setCancellationReason("");

        setCancellationSuccess(
            "Приказ успешно аннулирован."
        );

        const {
            data: updatedData,
            error: reloadError
        } = await supabase.rpc(
            "get_order_details",
            {
                p_order_id: order.id
            }
        );

        if (reloadError) {
            setError(
                "Приказ аннулирован, но не удалось обновить карточку."
            );
        } else {
            setData(updatedData);
        }

        await onUpdated();

    } catch {
        setCancellationError(
            "Не удалось завершить запрос. Обновите реестр и проверьте статус приказа."
        );
    } finally {
        setCancelling(false);
    }
}


    return (
        <div
            className="order-details-overlay"
            onClick={onClose}
        >
            <section
                className="order-details-modal"
                style={{ width: "min(960px, 96vw)", maxWidth: "960px" }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="order-details-heading"
                onClick={event => event.stopPropagation()}
            >

                <div className="order-details-top">

                    <div>
                        <div className="eyebrow">
                            101-Й ГВАРДЕЙСКИЙ МСП
                        </div>

                        <h2 id="order-details-heading">
                            Просмотр приказа
                        </h2>
                    </div>

                    <button
                        type="button"
                        className="order-details-close"
                        onClick={onClose}
                        aria-label="Закрыть"
                        autoFocus
                    >
                        ×
                    </button>

                </div>

                {loading ? (

                    <div className="order-details-message">
                        Загрузка сведений о приказе...
                    </div>

                ) : error ? (

                    <div className="order-details-message">
                        <h3>Ошибка загрузки</h3>
                        <p>{error}</p>
                    </div>

                ) : order && data ? (

                    <>

                        <OrderPaper orderId={order.id} number={order.order_number} date={order.order_date} title={order.title} content={order.content} basis={order.basis} signer={order.issued_by} rank={order.signer_rank} position={order.signer_position} external={order.source !== "portal"} summary={order.summary}/>

                        <div className="order-details-header">

                            <div className="order-details-number-row">

                                <h2>
                                    Приказ № {order.order_number}
                                </h2>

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

                            <h3>{order.title}</h3>

                        </div>

                        <div className="order-details-grid">

                            <div className="order-details-field">
                                <span>Категория приказа</span>
                                <strong>{order.order_type}</strong>
                            </div>

                            <div className="order-details-field">
                                <span>Дата издания</span>
                                <strong>
                                    {formatDate(order.order_date)}
                                </strong>
                            </div>

                            <div className="order-details-field">
                                <span>Приказ издал</span>
                                <strong>{order.issued_by}</strong>
                            </div>

                            <div className="order-details-field">
                                <span>Зарегистрировал</span>
                                <strong>
                                    {order.registered_by_name ||
                                        "Не указано"}
                                </strong>
                            </div>

                            <div className="order-details-field">
                                <span>Дата регистрации</span>
                                <strong>
                                    {formatDateTime(order.created_at)}
                                </strong>
                            </div>

                            {order.order_type ===
                                "Об окончании обучения" && (

                                <div className="order-details-field">
                                    <span>Количество выпускников</span>
                                    <strong>
                                        {data.graduates_count}
                                    </strong>
                                </div>

                            )}

                        </div>


                        {!!data.personnel?.length && <div className="order-details-section"><h4>Личный состав</h4>{data.personnel.map(p => <p key={p.id}>{p.full_name} — {p.rank_name}, {p.position_name}, {p.unit_name}</p>)}</div>}
                        {!!data.reports?.length && <div className="order-details-section"><h4>Связанные рапорты</h4>{data.reports.map(r => <p key={r.id}>{r.report_number} — {r.report_title}</p>)}</div>}
                        {order.summary && (order.source === "portal" || !!order.content) && (

                            <div className="order-details-section">
                                <h4>Краткое содержание</h4>
                                <p>{order.summary}</p>
                            </div>

                        )}

                        {order.order_type ===
                            "Об окончании обучения" && (

                            <div className="order-details-section">

                                <h4>
                                    Личный состав по приказу
                                </h4>

                                <div className="order-graduates-list">

                                    {data.graduates.length === 0 ? (

                                        <p>
                                            Связанные выпускники
                                            отсутствуют.
                                        </p>

                                    ) : data.graduates.map(
                                        graduate => (

                                        <div
                                            className="order-graduate-card"
                                            key={graduate.enrollment_id}
                                        >

                                            <div className="order-graduate-icon">
                                                ◆
                                            </div>

                                            <div className="order-graduate-info">

                                                <strong>
                                                    {graduate.full_name}
                                                </strong>

                                                <span>
                                                    {graduate.status}
                                                </span>

                                                <span>
                                                    Дата выпуска:{" "}
                                                    {formatDate(
                                                        graduate.completed_at
                                                    )}
                                                </span>

                                                {graduate.attempt_number !==
                                                    null && (

                                                    <span>
                                                        Попытка аттестации:{" "}
                                                        {graduate.attempt_number}
                                                    </span>

                                                )}

                                            </div>

                                            <div className="order-graduate-score">

                                                <strong>
                                                    {graduate.exam_score !== null
                                                        ? `${graduate.exam_score} / 100`
                                                        : "—"}
                                                </strong>

                                                <span>
                                                    Аттестация
                                                </span>

                                            </div>

                                        </div>

                                    ))}

                                </div>

                            </div>

                        )}

                        {order.notes && (

                            <div className="order-details-section">
                                <h4>Служебные примечания</h4>
                                <p>{order.notes}</p>
                            </div>

                        )}

                        {order.status === "Аннулирован" && (

                            <div className="order-cancellation-info">

                                <h4>Приказ аннулирован</h4>

                                <div className="order-details-grid">

                                    <div className="order-details-field">
                                        <span>Аннулировал</span>
                                        <strong>
                                            {order.cancelled_by_name ||
                                                "Не указано"}
                                        </strong>
                                    </div>

                                    <div className="order-details-field">
                                        <span>Дата аннулирования</span>
                                        <strong>
                                            {formatDateTime(
                                                order.cancelled_at
                                            )}
                                        </strong>
                                    </div>

                                </div>

                                <div className="order-details-field">
                                    <span>Причина аннулирования</span>
                                    <p>
                                        {order.cancellation_reason ||
                                            "Не указана"}
                                    </p>
                                </div>

                            </div>

                        )}

                    </>

                ) : (

                    <div className="order-details-message">
                        Приказ не найден.
                    </div>

                )}


{cancellationSuccess && (
    <div className="orders-success">
        ✓ {cancellationSuccess}
    </div>
)}

{showCancellation && isCancellable && (

    <div className="order-cancel-form">

        <h3>Аннулирование приказа</h3>

        <div className="order-cancel-warning">

            <strong>Внимание!</strong>

            <p>
                Приказ получит статус «Аннулирован».
                Все сведения о нём будут сохранены
                в реестре, а действие зафиксировано
                в журнале аудита.
            </p>

            <p>
                Оригинальное сообщение в Discord
                не будет изменено.
            </p>

        </div>

        <div className="order-field">

            <label>
                Причина аннулирования *
            </label>

            <textarea
                value={cancellationReason}
                maxLength={2000}
                rows={5}
                disabled={cancelling}
                placeholder="Укажите основание для аннулирования приказа..."
                onChange={event => {
                    setCancellationReason(
                        event.target.value
                    );
                    setCancellationError("");
                }}
            />

        </div>

        <div className="order-cancel-counter">
            {cancellationReason.length} / 2000
        </div>

        {cancellationError && (
            <div className="order-cancel-error">
                {cancellationError}
            </div>
        )}

        <div className="order-cancel-actions">

            <button
                type="button"
                className="orders-refresh"
                disabled={cancelling}
                onClick={() => {
                    setShowCancellation(false);
                    setCancellationReason("");
                    setCancellationError("");
                }}
            >
                Отмена
            </button>

            <button
                type="button"
                className="order-cancel-confirm"
                disabled={
                    cancelling ||
                    !cancellationReason.trim()
                }
                onClick={cancelOrder}
            >
                {cancelling
                    ? "Аннулирование..."
                    : "Подтвердить аннулирование"}
            </button>

        </div>

    </div>

)}

                <div className="order-details-footer">
                    {isCancellable && !showCancellation && (
    <button
        type="button"
        className="order-cancel-button"
        onClick={() => {
            setCancellationError("");
            setShowCancellation(true);
        }}
    >
        Аннулировать приказ
    </button>
)}

                    {order?.discord_url && (

                        <a
                            className="order-details-discord"
                            href={order.discord_url}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Оригинал в Discord ↗
                        </a>

                    )}

                    <button
                        type="button"
                        className="orders-refresh"
                        onClick={onClose}
                    >
                        Закрыть
                    </button>

                </div>

            </section>
        </div>
    );
}
