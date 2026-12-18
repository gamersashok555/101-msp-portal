
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Author = {
    id: string;
    full_name: string;
    rank: string | null;
    unit: string | null;
    unit_id: number | null;
    position: string | null;
    status: string;
};

type Recipient = {
    code: string;
    recipient_type: string;
    position: string;
    full_name: string | null;
    rank: string | null;
    is_vacant?: boolean;
};

type Category = {
    id: number;
    code: string;
    name: string;
    description: string;
};

type Unit = {
    id: number;
    name: string;
};

type FormData = {
    author: Author | null;
    recipients: Recipient[];
    categories: Category[];
    units: Unit[];
};

const kmbText =
    "Прошу Вас допустить меня к прохождению " +
    "курса молодого бойца (КМБ) в учебной роте " +
    "101-го гвардейского мотострелкового полка " +
    "с последующим прохождением итоговой аттестации.";

function formatDate(value: string) {

    if (!value) return "Не указано";

    const parts = value.split("-");

    return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function shortName(value: string) {

    const parts = value.trim().split(/\s+/);

    return [
        parts[0],
        ...parts.slice(1).map(part => part[0] + ".")
    ].join(" ");
}

export default function ReportForm() {

    const [data, setData] =
        useState<FormData | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [category, setCategory] = useState("");
    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");

    const [targetUnit, setTargetUnit] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [absenceDate, setAbsenceDate] = useState("");
    const [workResult, setWorkResult] = useState("");

    const [preview, setPreview] = useState(false);
    const [saving, setSaving] = useState(false);

    const [formError, setFormError] = useState("");
    const [success, setSuccess] = useState("");

    useEffect(() => {

        async function loadData() {

            setLoading(true);
            setError("");

            const { data, error } = await supabase.rpc(
                "get_report_form_data"
            );

            if (error) {
                setError(error.message);
            } else {
                setData(data as FormData);
            }

            setLoading(false);
        }

        loadData();

    }, []);

    function changeCategory(value: string) {

        setCategory(value);
        setTitle("");
        setContent(value === "kmb" ? kmbText : "");

        setTargetUnit("");
        setStartDate("");
        setEndDate("");
        setAbsenceDate("");
        setWorkResult("");

        setFormError("");
        setSuccess("");
        setPreview(false);
    }

    function resetForm() {

        changeCategory("");
    }

    const selectedCategory = data?.categories.find(
        item => item.code === category
    );

    const selectedUnit = data?.units.find(
        item => String(item.id) === targetUnit
    );

    const duration =
        startDate && endDate && endDate >= startDate
            ? Math.round(
                (
                    new Date(endDate).getTime() -
                    new Date(startDate).getTime()
                ) / 86400000
            ) + 1
            : 0;

    function validateForm() {

        if (!category) {
            return "Выберите категорию рапорта";
        }

        if (category === "free_form" && !title.trim()) {
            return "Укажите заголовок рапорта";
        }

        if (!content.trim() && category !== "kmb") {
            return "Заполните содержание рапорта";
        }

        if (category === "transfer" && !targetUnit) {
            return "Выберите подразделение";
        }

        if (category === "leave") {

            if (!startDate || !endDate) {
                return "Укажите период отпуска";
            }

            if (endDate < startDate) {
                return "Некорректный период отпуска";
            }
        }

        if (
            category === "roll_call_absence" &&
            !absenceDate
        ) {
            return "Укажите дату вечерней поверки";
        }

        if (
            category === "completed_work" &&
            !workResult.trim()
        ) {
            return "Укажите результат выполненной работы";
        }

        return "";
    }

    function openPreview() {

        const validationError = validateForm();

        if (validationError) {
            setFormError(validationError);
            return;
        }

        setFormError("");
        setPreview(true);
    }

    function getReportText() {

        switch (category) {

            case "dismissal":

                return (
                    "Прошу Вас уволить меня из состава " +
                    "101-го гвардейского мотострелкового " +
                    "полка по следующей причине: " +
                    content.trim()
                );

            case "transfer":

                return (
                    "Прошу Вас перевести меня в подразделение «" +
                    (selectedUnit?.name || "Не указано") +
                    "» по следующей причине: " +
                    content.trim()
                );

            case "leave":

                return (
                    "Прошу Вас предоставить мне отпуск " +
                    `с ${formatDate(startDate)} ` +
                    `по ${formatDate(endDate)} включительно ` +
                    "по следующей причине: " +
                    content.trim()
                );

            case "roll_call_absence":

                return (
                    "Прошу Вас разрешить мне отсутствовать " +
                    "на вечерней поверке " +
                    `${formatDate(absenceDate)} ` +
                    "по следующей причине: " +
                    content.trim()
                );

            case "completed_work":

                return (
                    "Докладываю Вам о выполненной работе:\n\n" +
                    content.trim() +
                    "\n\nРезультат:\n" +
                    workResult.trim()
                );

            case "kmb":

                return content.trim() || kmbText;

            default:

                return content.trim();
        }
    }

    async function submitReport() {

        const validationError = validateForm();

        if (validationError) {
            setFormError(validationError);
            return;
        }

        if (saving) return;

        if (!window.confirm(
            "Подтвердить подачу рапорта?"
        )) return;

        setSaving(true);
        setFormError("");

        const additionalData: Record<
            string,
            string | number
        > = {};

        if (category === "transfer") {

            additionalData.target_unit_id =
                Number(targetUnit);
        }

        if (category === "leave") {

            additionalData.start_date = startDate;
            additionalData.end_date = endDate;
        }

        if (category === "roll_call_absence") {

            additionalData.absence_date = absenceDate;
        }

        if (category === "completed_work") {

            additionalData.work_result =
                workResult.trim();
        }

        try {

            const { data: reportId, error } =
                await supabase.rpc("submit_report", {

                    p_category_code: category,

                    p_title:
                        category === "free_form"
                            ? title.trim()
                            : null,

                    p_content: getReportText(),

                    p_form_data: additionalData
                });

            if (error) {
                throw new Error(error.message);
            }

            const { data: report } = await supabase
                .from("reports")
                .select("report_number")
                .eq("id", reportId)
                .maybeSingle();

            resetForm();

            setSuccess(
                report?.report_number
                    ? `Рапорт № ${report.report_number} успешно зарегистрирован.`
                    : "Рапорт успешно зарегистрирован."
            );

        } catch (error) {

            setFormError(
                error instanceof Error
                    ? error.message
                    : "Не удалось подать рапорт"
            );

        } finally {

            setSaving(false);
        }
    }

    if (loading) {
        return (
            <div className="panel">
                Загрузка формы...
            </div>
        );
    }

    if (error) {
        return (
            <div className="panel">
                <div className="report-error">
                    {error}
                </div>
            </div>
        );
    }

    if (!data?.author) {
        return (
            <div className="panel">

                <h2>Подача рапорта недоступна</h2>

                <p>
                    Ваш аккаунт не привязан
                    к реестру личного состава.
                    Обратитесь к администратору.
                </p>

            </div>
        );
    }

    if (data.author.status === "Уволен") {
        return (
            <div className="panel">

                <h2>Подача рапорта недоступна</h2>

                <p>
                    Вы уволены из состава полка.
                </p>

            </div>
        );
    }

    const author = data.author;

    return (

        <div className="report-form">

            <div className="training-heading">

                <div className="eyebrow">
                    ДОКУМЕНТООБОРОТ ПОЛКА
                </div>

                <h1>Подача рапорта</h1>

                <p>
                    Заполните необходимые сведения
                    для регистрации рапорта.
                </p>

            </div>

            {success && (

                <div className="report-success">
                    {success}
                </div>

            )}

            <div className="report-form-panel">

                <h3>Сведения о военнослужащем</h3>

                <div className="report-author-grid">

                    {[
                        ["ФИО", author.full_name],
                        ["Звание", author.rank],
                        ["Подразделение", author.unit],
                        ["Должность", author.position]
                    ].map(([label, value]) => (

                        <div key={label}>

                            <span>{label}</span>

                            <strong>
                                {value || "Не указано"}
                            </strong>

                        </div>

                    ))}

                </div>

                <p className="report-hint">
                    Сведения автоматически получены
                    из реестра личного состава.
                </p>

            </div>

            <div className="report-form-panel">

                <h3>Адресаты</h3>

                {data.recipients.map(recipient => (

                    <div
                        className="report-recipient"
                        key={recipient.code}
                    >

                        <span className="report-recipient-type">

                            {recipient.recipient_type === "main"
                                ? "Основной адресат"
                                : "Копия"}

                        </span>

                        <strong>
                            {recipient.position}
                        </strong>

                        {recipient.full_name ? (
                            <span>
                                {recipient.rank}{" "}
                                {recipient.full_name}
                            </span>
                        ) : (
                            <span style={{ color: "var(--gold)" }}>
                                Должность вакантна
                            </span>
                        )}

                    </div>

                ))}

            </div>

            <fieldset
                className="report-form-panel report-fields"
                disabled={saving}
            >

                <h3>Содержание рапорта</h3>

                <label>

                    Категория рапорта *

                    <select
                        value={category}
                        onChange={event =>
                            changeCategory(event.target.value)
                        }
                    >

                        <option value="">
                            Выберите категорию
                        </option>

                        {data.categories.map(item => (

                            <option
                                key={item.id}
                                value={item.code}
                            >

                                {item.name}

                            </option>

                        ))}

                    </select>

                </label>

                {selectedCategory && (

                    <p className="report-hint">
                        {selectedCategory.description}
                    </p>

                )}

                {category === "free_form" && (

                    <label>

                        Заголовок рапорта *

                        <input
                            value={title}
                            maxLength={200}
                            onChange={event =>
                                setTitle(event.target.value)
                            }
                            placeholder="Укажите заголовок"
                        />

                    </label>

                )}

                {category === "transfer" && (

                    <label>

                        Желаемое подразделение *

                        <select
                            value={targetUnit}
                            onChange={event =>
                                setTargetUnit(event.target.value)
                            }
                        >

                            <option value="">
                                Выберите подразделение
                            </option>

                            {data.units
                                .filter(unit =>
                                    unit.id !== author.unit_id
                                )
                                .map(unit => (

                                    <option
                                        key={unit.id}
                                        value={unit.id}
                                    >

                                        {unit.name}

                                    </option>

                                ))}

                        </select>

                    </label>

                )}

                {category === "leave" && (

                    <>

                        <div className="report-date-grid">

                            <label>

                                Начало отпуска *

                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={event =>
                                        setStartDate(
                                            event.target.value
                                        )
                                    }
                                />

                            </label>

                            <label>

                                Окончание отпуска *

                                <input
                                    type="date"
                                    value={endDate}
                                    min={startDate || undefined}
                                    onChange={event =>
                                        setEndDate(
                                            event.target.value
                                        )
                                    }
                                />

                            </label>

                        </div>

                        {duration > 0 && (

                            <div className="report-hint">

                                Продолжительность:
                                {" "}{duration} кал. дн.

                            </div>

                        )}

                    </>

                )}

                {category === "roll_call_absence" && (

                    <label>

                        Дата вечерней поверки *

                        <input
                            type="date"
                            value={absenceDate}
                            onChange={event =>
                                setAbsenceDate(event.target.value)
                            }
                        />

                    </label>

                )}

                {category && (

                    <label>

                        {category === "completed_work"
                            ? "Описание выполненной работы *"
                            : category === "free_form" ||
                              category === "kmb"
                                ? "Содержание рапорта *"
                                : "Причина *"}

                        <textarea
                            rows={6}
                            value={content}
                            maxLength={9000}
                            onChange={event =>
                                setContent(event.target.value)
                            }
                            placeholder="Введите текст..."
                        />

                        <span className="report-hint">
                            {content.length} / 9000
                        </span>

                    </label>

                )}

                {category === "completed_work" && (

                    <label>

                        Результат выполненной работы *

                        <textarea
                            rows={4}
                            value={workResult}
                            maxLength={5000}
                            onChange={event =>
                                setWorkResult(event.target.value)
                            }
                        />

                    </label>

                )}

                {category === "kmb" && (

                    <div className="report-info">

                        После одобрения рапорта
                        вы будете автоматически зачислены
                        в реестр курсантов учебной части.

                    </div>

                )}

                {formError && (

                    <div className="report-error">
                        {formError}
                    </div>

                )}

                <div className="report-form-actions">

                    <button
                        type="button"
                        className="report-secondary-button"
                        onClick={resetForm}
                    >

                        Очистить

                    </button>

                    <button
                        type="button"
                        className="report-primary-button"
                        onClick={openPreview}
                    >

                        Предварительный просмотр →

                    </button>

                </div>

            </fieldset>

            {preview && (

                <div
                    className="report-preview-overlay"
                    onClick={() => {
                        if (!saving) setPreview(false);
                    }}
                >

                    <div
                        className="report-preview-modal"
                        onClick={event =>
                            event.stopPropagation()
                        }
                    >

                        <div className="report-preview-header">

                            <h2>
                                Предварительный просмотр
                            </h2>

                            <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                    setPreview(false)
                                }
                            >

                                ×

                            </button>

                        </div>

                        <div className="report-paper">

                            <div className="report-paper-meta">

                                ПРОЕКТ РАПОРТА

                            </div>

                            <div
                                className="report-paper-address"
                                style={{
                                    width: "48%",
                                    marginLeft: "auto",
                                    marginRight: 0,
                                    textAlign: "left"
                                }}
                            >
                                {data.recipients.map(item => (
                                    <div
                                        key={item.code}
                                        style={{ marginBottom: "18px" }}
                                    >
                                        {item.recipient_type === "copy" && (
                                            <span>Копия: </span>
                                        )}

                                        {item.position}

                                        <br />

                                        {item.full_name ? (
                                            <>
                                                {item.rank || ""}
                                                <br />
                                                {item.full_name}
                                            </>
                                        ) : (
                                            <span style={{ fontStyle: "italic" }}>
                                                Должность вакантна
                                            </span>
                                        )}
                                    </div>
                                ))}

                                <div
                                    className="report-paper-author"
                                    style={{ marginTop: "24px" }}
                                >
                                    От: {author.position || ""}

                                    <br />

                                    {author.unit || ""}

                                    <br />

                                    {author.rank || ""}

                                    <br />

                                    {author.full_name}
                                </div>
                            </div>

                            <h2>РАПОРТ</h2>

                            {category === "free_form" && (

                                <h4>{title}</h4>

                            )}

                            <div className="report-paper-content">

                                {getReportText()}

                            </div>

                            <div className="report-paper-footer">

                                <span>
                                    Дата регистрации
                                </span>

                                <i>
                                    {shortName(author.full_name)}
                                </i>

                            </div>

                        </div>

                        <p className="report-hint">

                            Регистрационный номер и дата
                            будут присвоены после подачи.

                        </p>

                        {formError && (

                            <div className="report-error">
                                {formError}
                            </div>

                        )}

                        <div className="report-form-actions">

                            <button
                                type="button"
                                className="report-secondary-button"
                                disabled={saving}
                                onClick={() =>
                                    setPreview(false)
                                }
                            >

                                Вернуться к редактированию

                            </button>

                            <button
                                type="button"
                                className="report-primary-button"
                                disabled={saving}
                                onClick={submitReport}
                            >

                                {saving
                                    ? "Регистрация..."
                                    : "Подать рапорт"}

                            </button>

                        </div>

                    </div>

                </div>

            )}

        </div>

    );
}
