"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Props = {
    reportId: string;
    onSaved: () => void | Promise<void>;
    onCancel: () => void;
};
type Report = {
    report_number: string;
    category_code: string;
    category_name: string;
    title: string;
    content: string;
    status: string;
    resolution: string | null;
    revision_number: number;
    form_data: Record<string, unknown>;
};
type Unit = { id: number; name: string };

export default function ReportEdit({ reportId, onSaved, onCancel }: Props) {
    const [report, setReport] = useState<Report | null>(null);
    const [units, setUnits] = useState<Unit[]>([]);
    const [ownUnit, setOwnUnit] = useState("");
    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [targetUnit, setTargetUnit] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [absenceDate, setAbsenceDate] = useState("");
    const [workResult, setWorkResult] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setLoading(true);
            setError("");
            setReport(null);
            setSaved(false);
            try {
                const [details, form, auth] = await Promise.all([
                    supabase.rpc("get_report_details", { p_report_id: reportId }),
                    supabase.rpc("get_report_form_data"),
                    supabase.auth.getUser()
                ]);
                if (details.error) throw details.error;
                if (form.error) throw form.error;
                if (auth.error) throw auth.error;
                if (!auth.data.user || details.data?.author_id !== auth.data.user.id)
                    throw new Error("Можно редактировать только собственный рапорт");
                const r = details.data as Report;
                if (r.status !== "Возвращён на доработку")
                    throw new Error("Рапорт недоступен для доработки");
                if (cancelled) return;
                const f = r.form_data || {};
                setReport(r);
                setTitle(r.title);
                setContent(r.content);
                setTargetUnit(String(f.target_unit_id ?? ""));
                setStartDate(String(f.start_date ?? ""));
                setEndDate(String(f.end_date ?? ""));
                setAbsenceDate(String(f.absence_date ?? ""));
                setWorkResult(String(f.work_result ?? ""));
                setUnits(form.data?.units || []);
                setOwnUnit(String(form.data?.author?.unit_id ?? ""));
            } catch (e) {
                if (!cancelled) setError(e instanceof Error ? e.message : (e as {message?: string})?.message || "Не удалось загрузить рапорт");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        void load();
        return () => { cancelled = true; };
    }, [reportId]);

    async function submit() {
        if (!report || saving || saved) return;
        setError("");
        const data: Record<string, unknown> = {};
        if (!title.trim() || title.trim().length > 200 || !content.trim() || content.trim().length > 10000) {
            setError("Проверьте название и содержание рапорта");
            return;
        }
        switch (report.category_code) {
            case "transfer":
                if (!units.some(u => String(u.id) === targetUnit) || targetUnit === ownUnit) {
                    setError("Выберите другое подразделение"); return;
                }
                data.target_unit_id = Number(targetUnit); break;
            case "leave":
                if (!startDate || !endDate || endDate < startDate) {
                    setError("Укажите корректный период отпуска"); return;
                }
                data.start_date = startDate; data.end_date = endDate; break;
            case "roll_call_absence":
                if (!absenceDate) { setError("Укажите дату отсутствия"); return; }
                data.absence_date = absenceDate; break;
            case "completed_work":
                if (!workResult.trim() || workResult.trim().length > 5000) {
                    setError("Укажите результат работы"); return;
                }
                data.work_result = workResult.trim(); break;
        }
        if (!window.confirm("Подать исправленный рапорт повторно? Проверьте соответствие текста указанным полям.")) return;
        setSaving(true);
        try {
            const result = await supabase.rpc("resubmit_report", {
                p_report_id: reportId,
                p_title: title.trim(),
                p_content: content.trim(),
                p_form_data: data
            });
            if (result.error) throw result.error;
            setSaved(true);
            await onSaved();
        } catch (e) {
            setError(e instanceof Error ? e.message : (e as {message?: string})?.message || "Не удалось завершить действие");
        } finally { setSaving(false); }
    }

    if (loading) return <div className="panel">Загрузка рапорта...</div>;
    if (!report) return <div className="report-fields"><div className="report-error">{error}</div><button type="button" className="report-secondary-button" onClick={onCancel}>Назад</button></div>;
    return (
        <div className="report-form-panel report-fields">
            <h3>Доработка рапорта № {report.report_number}</h3>
            <div className="report-info">{report.category_name} · Редакция № {report.revision_number} → {report.revision_number + 1}</div>
            <div className="report-detail-resolution">
                <h3>Резолюция командования</h3>
                <p>{report.resolution || "Резолюция отсутствует"}</p>
            </div>
            <fieldset disabled={saving || saved} className="report-fields" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                <label>Название<input value={title} readOnly={report.category_code !== "free_form"} maxLength={200} onChange={e => setTitle(e.target.value)} /></label>
                {report.category_code === "transfer" && <label>Подразделение<select value={targetUnit} onChange={e => setTargetUnit(e.target.value)}><option value="">Выберите подразделение</option>{units.filter(u => String(u.id) !== ownUnit).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
                {report.category_code === "leave" && <div className="report-date-grid"><label>Начало отпуска<input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></label><label>Окончание отпуска<input type="date" value={endDate} min={startDate || undefined} onChange={e => setEndDate(e.target.value)} /></label></div>}
                {report.category_code === "roll_call_absence" && <label>Дата отсутствия<input type="date" value={absenceDate} onChange={e => setAbsenceDate(e.target.value)} /></label>}
                {report.category_code === "completed_work" && <label>Результат работы<textarea rows={4} maxLength={5000} value={workResult} onChange={e => setWorkResult(e.target.value)} /></label>}
                <label>Полный текст рапорта<textarea rows={10} maxLength={10000} value={content} onChange={e => setContent(e.target.value)} /></label>
                <div className="report-hint">{content.length}/10000 символов. При изменении дат, подразделения или результата работы исправьте также соответствующие сведения в полном тексте рапорта.</div>
            </fieldset>
            {error && <div className="report-error">{error}</div>}
            {saved && <div className="report-success">Рапорт подан повторно.</div>}
            <div className="report-form-actions">
                <button type="button" className="report-secondary-button" disabled={saving} onClick={onCancel}>{saved ? "Закрыть" : "Отмена"}</button>
                <button type="button" className="report-primary-button" disabled={saving || saved} onClick={submit}>{saving ? "Сохранение..." : "Подать повторно"}</button>
            </div>
        </div>
    );
}
