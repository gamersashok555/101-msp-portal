"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import TrainingLessonEdit from "./TrainingLessonEdit";
import TrainingLessonDelete from "./TrainingLessonDelete";

type Evidence = { id: string; evidence_type: "photo" | "video"; file_path: string | null; file_name: string | null; evidence_url: string | null; comment: string | null };
type Lesson = { created_by: string; id: string; lesson_number: string; title: string; subject_name: string; lesson_type: string; lesson_date: string; instructor_full_name: string; instructor_rank: string | null; instructor_position: string | null; content: string; notes: string | null; created_at: string; updated_at: string; participants: { id: string; full_name: string; rank_name: string | null }[]; evidence: Evidence[] };
const bucket = "training-evidence";
function message(e: unknown) { return (e as {message?: string})?.message || "Не удалось выполнить операцию"; }
function safeUrl(value: string | null) { try { const u = new URL(value || ""); return u.protocol === "https:" && !u.username && !u.password ? u.href : null; } catch { return null; } }
export default function TrainingLessonDetails({ lessonId, onClose, role = "soldier", onChanged }: { lessonId: string; onClose: () => void; role?: string; onChanged?: (warning?: string) => void }) {
    const [lesson, setLesson] = useState<Lesson | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [urls, setUrls] = useState<Record<string, string>>({});
    const [zoom, setZoom] = useState<string | null>(null);
    const [retry, setRetry] = useState(0);
    const [userId, setUserId] = useState<string | null>(null);
    const [mode, setMode] = useState<"edit" | "delete" | null>(null);
    useEffect(() => { let active = true; void supabase.auth.getUser().then(({data}) => { if (active) setUserId(data.user?.id ?? null); }); return () => { active = false; }; }, []);
    const manager = role === "admin" || role === "officer";
    const canEdit = manager || (role === "instructor" && !!userId && lesson?.created_by === userId);
    useEffect(() => {
        let active = true;
        setLoading(true); setError(""); setLesson(null); setUrls({}); setZoom(null);
        async function load() {
            try {
                const {data, error} = await supabase.from("training_lessons").select("*, participants:training_lesson_participants(id,full_name,rank_name), evidence:training_lesson_evidence(id,evidence_type,file_path,file_name,evidence_url,comment)").eq("id", lessonId).single();
                if (error) throw error;
                const row = data as Lesson;
                if (!active) return;
                setLesson(row);
                const pairs = await Promise.all(row.evidence.filter(e => e.evidence_type === "photo" && e.file_path).map(async e => {
                    const {data} = await supabase.storage.from(bucket).createSignedUrl(e.file_path!, 300);
                    return [e.id, data?.signedUrl || ""] as const;
                }));
                if (active) setUrls(Object.fromEntries(pairs));
            } catch (e) { if (active) setError(message(e)); }
            finally { if (active) setLoading(false); }
        }
        void load(); return () => { active = false; };
    }, [lessonId, retry]);
    useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !mode) { if (zoom) setZoom(null); else onClose(); } }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [zoom, onClose, mode]);
    async function openPhoto(e: Evidence) {
        if (!e.file_path) return;
        try { const {data, error} = await supabase.storage.from(bucket).createSignedUrl(e.file_path, 300); if (error) throw error; setZoom(data.signedUrl); setUrls(old => ({...old, [e.id]: data.signedUrl})); } catch (err) { setError(message(err)); }
    }
    async function download(e: Evidence) {
        if (!e.file_path) return;
        try { const {data, error} = await supabase.storage.from(bucket).download(e.file_path); if (error) throw error; const url = URL.createObjectURL(data); const a = document.createElement("a"); a.href = url; a.download = e.file_name || "photo"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (err) { setError(message(err)); }
    }
    if (lesson && mode === "edit" && canEdit) return <TrainingLessonEdit lessonId={lesson.id} onClose={() => setMode(null)} onUpdated={warning => { setMode(null); setRetry(x => x + 1); onChanged?.(warning); }} />;
    if (lesson && mode === "delete" && manager) return <TrainingLessonDelete lessonId={lesson.id} lessonNumber={lesson.lesson_number} title={lesson.title} updatedAt={lesson.updated_at} onClose={() => setMode(null)} onDeleted={warning => { onChanged?.(warning); onClose(); }} />;
    return <div className="journal-form-overlay"><div className="journal-form-modal journal-details-modal" role="dialog" aria-modal="true" aria-label="Карточка занятия">
        <div className="journal-form-header"><div><h2>{lesson?.lesson_number || "Карточка занятия"}</h2><p>{lesson?.title}</p></div><button className="journal-close-button" onClick={onClose} aria-label="Закрыть">×</button></div>
        {error && <div className="journal-error">{error} <button className="journal-secondary-button" onClick={() => setRetry(x => x + 1)}>Обновить</button></div>}
        {loading ? <div className="journal-empty">Загрузка карточки...</div> : lesson && <div className="journal-detail-body">
            <div className="journal-author-panel"><small>Инструктор</small><strong>{lesson.instructor_rank} {lesson.instructor_full_name}</strong><span>{lesson.instructor_position}</span></div>
            <section className="journal-form-section"><h3>Сведения о занятии</h3><div className="journal-detail-meta"><div><small>Дата проведения</small><strong>{new Date(lesson.lesson_date + "T00:00:00").toLocaleDateString("ru-RU")}</strong></div><div><small>Дисциплина</small><strong>{lesson.subject_name}</strong></div><div><small>Вид занятия</small><strong>{lesson.lesson_type}</strong></div></div></section>
            <section className="journal-form-section"><h3>Присутствовавшие курсанты ({lesson.participants.length})</h3><ol className="journal-participant-list">{[...lesson.participants].sort((a,b) => a.full_name.localeCompare(b.full_name,"ru")).map(p => <li key={p.id}>{p.rank_name} {p.full_name}</li>)}</ol></section>
            <section className="journal-form-section"><h3>Содержание занятия</h3><div className="journal-detail-text">{lesson.content}</div>{lesson.notes && <><h3>Примечания</h3><div className="journal-detail-text">{lesson.notes}</div></>}</section>
            <section className="journal-form-section"><h3>Доказательства проведения</h3><div className="journal-photo-grid">{lesson.evidence.filter(e => e.evidence_type === "photo").map(e => <div className="journal-evidence-item" key={e.id}><button className="journal-photo-button" onClick={() => void openPhoto(e)}>{urls[e.id] ? <img src={urls[e.id]} alt={e.file_name || "Фото занятия"} onError={() => setUrls(old => ({...old, [e.id]: ""}))}/> : "Открыть фотографию"}</button><strong>{e.file_name}</strong>{e.comment && <div className="journal-detail-text">{e.comment}</div>}<button className="journal-secondary-button" onClick={() => void download(e)}>Скачать</button></div>)}</div>
            {lesson.evidence.filter(e => e.evidence_type === "video").map((e,i) => <div className="journal-evidence-item" key={e.id}><strong>Видеозапись №{i+1}</strong>{safeUrl(e.evidence_url) ? <a className="journal-video-link" href={safeUrl(e.evidence_url)!} target="_blank" rel="noopener noreferrer">Открыть видеозапись ↗</a> : <span>Ссылка недоступна</span>}{e.comment && <div className="journal-detail-text">{e.comment}</div>}</div>)}</section>
            <div className="journal-detail-meta"><div><small>Зарегистрировано</small><span>{new Date(lesson.created_at).toLocaleString("ru-RU")}</span></div><div><small>Последнее изменение</small><span>{new Date(lesson.updated_at).toLocaleString("ru-RU")}</span></div></div>
            <div className="journal-form-actions">{canEdit && <button className="journal-primary-button" onClick={() => setMode("edit")}>Редактировать</button>}{manager && <button className="journal-remove-button" onClick={() => setMode("delete")}>Удалить занятие</button>}<button className="journal-secondary-button" onClick={onClose}>Закрыть</button></div>
        </div>}
    </div>{zoom && <div className="journal-photo-lightbox" role="dialog" aria-label="Просмотр фотографии"><button className="journal-close-button" onClick={() => setZoom(null)} aria-label="Закрыть фотографию">×</button><img src={zoom} alt="Фотография занятия"/></div>}</div>;
}
