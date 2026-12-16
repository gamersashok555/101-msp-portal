"use client";

import { useState, useRef } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";

type Props = {
    lessonId: string;
    lessonNumber: string;
    title: string;
    updatedAt: string;
    onClose: () => void;
    onDeleted: (warning?: string) => void;
};

export default function TrainingLessonDelete({
    lessonId, lessonNumber, title, updatedAt, onClose, onDeleted
}: Props) {
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const busy = useRef(false);

    async function removeLesson(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy.current) return;
        const value = reason.trim();
        if (!value || value.length > 2000) {
            setError("Укажите причину удаления (до 2000 символов).");
            return;
        }
        busy.current = true;
        setSaving(true);
        setError("");
        let deleted = false;
        let warning: string | undefined;
        try {
            const { data, error: rpcError } = await supabase.rpc(
                "delete_training_lesson", {
                    p_lesson_id: lessonId,
                    p_reason: value,
                    p_expected_updated_at: updatedAt
                }
            );
            if (rpcError) throw rpcError;
            deleted = true;
            const paths: string[] = Array.isArray(data?.file_paths)
                ? data.file_paths.filter((path: unknown): path is string => typeof path === "string")
                : [];
            if (paths.length) {
                try {
                    const { data: removed, error: cleanupError } = await supabase.storage
                        .from("training-evidence").remove(paths);
                    if (cleanupError || !removed || removed.length < paths.length) {
                        warning = "Занятие удалено, но очистка части фотографий не подтверждена. Проверьте Storage.";
                    }
                } catch {
                    warning = "Занятие удалено, но не удалось подтвердить очистку фотографий в Storage.";
                }
            }
        } catch (err) {
            setError((err as { message?: string })?.message || "Не удалось подтвердить удаление. Обновите журнал перед повторной попыткой.");
        } finally {
            busy.current = false;
            setSaving(false);
        }
        if (deleted) onDeleted(warning);
    }

    return (
        <div className="journal-form-overlay" style={{ zIndex: 1400 }}>
            <div className="journal-form-modal" style={{ maxWidth: 560 }}
                role="dialog" aria-modal="true" aria-labelledby="journal-delete-title">
                <div className="journal-form-header">
                    <div>
                        <h2 id="journal-delete-title">Удаление занятия</h2>
                        <p>{lessonNumber} · {title}</p>
                    </div>
                    <button type="button" className="journal-close-button"
                        disabled={saving} onClick={onClose} aria-label="Закрыть">×</button>
                </div>
                <div className="journal-error" role="note">
                    Занятие, список участников и доказательства будут удалены.
                    Восстановление через интерфейс не предусмотрено.
                </div>
                {error && <div className="journal-error" role="alert">{error}</div>}
                <form className="journal-registration-form" onSubmit={removeLesson}>
                    <fieldset disabled={saving}>
                        <label>
                            Причина удаления *
                            <textarea required rows={4} maxLength={2000} value={reason}
                                onChange={event => setReason(event.target.value)}
                                placeholder="Укажите причину удаления занятия..." />
                        </label>
                        <small className="journal-muted">{reason.length}/2000</small>
                        <small className="journal-muted">Причина и сведения о занятии сохраняются в техническом аудите.</small>
                        <div className="journal-form-actions">
                            <button type="button" className="journal-secondary-button" onClick={onClose}>Отмена</button>
                            <button type="submit" className="journal-remove-button"
                                disabled={saving || !reason.trim()}>
                                {saving ? "Удаление..." : "Удалить занятие"}
                            </button>
                        </div>
                    </fieldset>
                </form>
            </div>
        </div>
    );
}
