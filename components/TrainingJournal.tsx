
"use client";

import { KMB_ENABLED } from "@/lib/features";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import TrainingLessonForm from "./TrainingLessonForm";
import TrainingLessonDetails from "./TrainingLessonDetails";
import TrainingLessonEdit from "./TrainingLessonEdit";

type Lesson = {
    id: string;
    lesson_number: string;
    subject_id: number;
    subject_name: string;
    instructor_id: string;
    instructor_full_name: string;
    instructor_rank: string | null;
    instructor_position: string | null;
    lesson_date: string;
    title: string;
    lesson_type: string;
    content: string;
    notes: string | null;
    created_by: string;
    created_at: string;
    updated_at: string;
    participants: {
        id: string;
        full_name: string;
    }[];
    evidence: {
        id: string;
        evidence_type: "photo" | "video";
    }[];
};

type Props = {
    role: string;
};

function EnabledTrainingJournal({ role }: Props) {
    const [lessons, setLessons] = useState<Lesson[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [warning, setWarning] = useState("");
    const [search, setSearch] = useState("");
    const [subject, setSubject] = useState("");
    const [lessonType, setLessonType] = useState("");
    const [instructor, setInstructor] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [sort, setSort] = useState("newest");
    const [showForm, setShowForm] = useState(false);
    const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
    const [editingLessonId, setEditingLessonId] = useState<string | null>(null);

    const canRegister = [
        "admin",
        "officer",
        "instructor"
    ].includes(role);

    async function loadLessons() {
        setLoading(true);
        setError("");

        try {
            const { data, error } = await supabase
                .from("training_lessons")
                .select(`
                    *,
                    participants:training_lesson_participants(
                        id,
                        full_name
                    ),
                    evidence:training_lesson_evidence(
                        id,
                        evidence_type
                    )
                `)
                .order("lesson_date", {
                    ascending: false
                })
                .order("created_at", {
                    ascending: false
                });

            if (error) throw error;

            setLessons((data || []) as Lesson[]);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : (err as { message?: string })?.message
                        || "Не удалось загрузить журнал занятий"
            );
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void loadLessons();
    }, []);

    const subjects = Array.from(
        new Set(
            lessons.map(lesson => lesson.subject_name)
        )
    ).sort((a, b) => a.localeCompare(b, "ru"));

    const instructors = Array.from(
        new Map(
            lessons.map(lesson => [
                lesson.instructor_id,
                {
                    id: lesson.instructor_id,
                    name: lesson.instructor_full_name
                }
            ])
        ).values()
    ).sort((a, b) =>
        a.name.localeCompare(b.name, "ru")
    );

    const filteredLessons = lessons
        .filter(lesson => {
            const query = search.trim().toLowerCase();

            const searchable = [
                lesson.lesson_number,
                lesson.title,
                lesson.subject_name,
                lesson.instructor_full_name,
                ...lesson.participants.map(
                    participant => participant.full_name
                )
            ].join(" ").toLowerCase();

            return (
                searchable.includes(query) &&
                (!subject ||
                    lesson.subject_name === subject) &&
                (!lessonType ||
                    lesson.lesson_type === lessonType) &&
                (!instructor ||
                    lesson.instructor_id === instructor) &&
                (!dateFrom ||
                    lesson.lesson_date >= dateFrom) &&
                (!dateTo ||
                    lesson.lesson_date <= dateTo)
            );
        })
        .sort((a, b) => {
            const result =
                a.lesson_date.localeCompare(b.lesson_date) ||
                a.created_at.localeCompare(b.created_at);

            return sort === "oldest" ? result : -result;
        });

    function resetFilters() {
        setSearch("");
        setSubject("");
        setLessonType("");
        setInstructor("");
        setDateFrom("");
        setDateTo("");
        setSort("newest");
    }

    function formatDate(date: string) {
        return new Date(
            date + "T00:00:00"
        ).toLocaleDateString("ru-RU");
    }

    return (
        <div className="journal-container">

            <div className="journal-header">
                <div>
                    <h2>Журнал занятий</h2>

                    <p>
                        Реестр проведённых учебных занятий
                        личного состава
                    </p>
                </div>

                {canRegister && (
                    <button
                        className="journal-primary-button"
                        onClick={() => setShowForm(true)}
                    >
                        + Зарегистрировать занятие
                    </button>
                )}
            </div>

            {warning && <div className="journal-error" role="alert">{warning} <button className="journal-secondary-button" onClick={() => setWarning("")}>Закрыть</button></div>}
            <div className="journal-filters">

                <input
                    className="journal-search"
                    placeholder="Поиск по номеру, теме, инструктору или курсанту..."
                    value={search}
                    onChange={e =>
                        setSearch(e.target.value)
                    }
                />

                <div className="journal-filter-grid">

                    <select
                        value={subject}
                        onChange={e =>
                            setSubject(e.target.value)
                        }
                    >
                        <option value="">
                            Все дисциплины
                        </option>

                        {subjects.map(item => (
                            <option key={item} value={item}>
                                {item}
                            </option>
                        ))}
                    </select>

                    <select
                        value={lessonType}
                        onChange={e =>
                            setLessonType(e.target.value)
                        }
                    >
                        <option value="">
                            Все виды занятий
                        </option>

                        <option>Теоретическое</option>
                        <option>Практическое</option>
                        <option>Комбинированное</option>
                    </select>

                    <select
                        value={instructor}
                        onChange={e =>
                            setInstructor(e.target.value)
                        }
                    >
                        <option value="">
                            Все инструкторы
                        </option>

                        {instructors.map(item => (
                            <option
                                key={item.id}
                                value={item.id}
                            >
                                {item.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={sort}
                        onChange={e =>
                            setSort(e.target.value)
                        }
                    >
                        <option value="newest">
                            Сначала новые
                        </option>

                        <option value="oldest">
                            Сначала старые
                        </option>
                    </select>

                </div>

                <div className="journal-date-filters">

                    <label>
                        Дата с

                        <input
                            type="date"
                            value={dateFrom}
                            onChange={e =>
                                setDateFrom(e.target.value)
                            }
                        />
                    </label>

                    <label>
                        Дата по

                        <input
                            type="date"
                            value={dateTo}
                            onChange={e =>
                                setDateTo(e.target.value)
                            }
                        />
                    </label>

                    <button
                        className="journal-secondary-button"
                        onClick={resetFilters}
                    >
                        Сбросить фильтры
                    </button>

                </div>
            </div>

            {loading ? (
                <div className="journal-empty">
                    Загрузка журнала занятий...
                </div>
            ) : error ? (
                <div className="journal-error">
                    <p>{error}</p>

                    <button
                        className="journal-secondary-button"
                        onClick={loadLessons}
                    >
                        Повторить загрузку
                    </button>
                </div>
            ) : filteredLessons.length === 0 ? (
                <div className="journal-empty">
                    <h3>
                        {lessons.length === 0
                            ? "Журнал занятий пуст"
                            : "Занятия не найдены"}
                    </h3>

                    <p>
                        {lessons.length === 0
                            ? "Зарегистрированные занятия будут отображаться здесь."
                            : "Попробуйте изменить параметры поиска."}
                    </p>
                </div>
            ) : (
                <div className="journal-list">

                    {filteredLessons.map(lesson => {
                        const photos = lesson.evidence.filter(
                            item =>
                                item.evidence_type === "photo"
                        ).length;

                        const videos = lesson.evidence.filter(
                            item =>
                                item.evidence_type === "video"
                        ).length;

                        return (
                            <article
                                key={lesson.id}
                                className="journal-card"
                            >
                                <div className="journal-card-top">

                                    <span className="journal-number">
                                        {lesson.lesson_number}
                                    </span>

                                    <span className="journal-date">
                                        {formatDate(
                                            lesson.lesson_date
                                        )}
                                    </span>

                                </div>

                                <h3>{lesson.title}</h3>

                                <div className="journal-card-subject">
                                    {lesson.subject_name}
                                    {" · "}
                                    {lesson.lesson_type}
                                </div>

                                <div className="journal-instructor">

                                    <span>
                                        Инструктор
                                    </span>

                                    <strong>
                                        {lesson.instructor_rank
                                            ? lesson.instructor_rank + " "
                                            : ""}
                                        {lesson.instructor_full_name}
                                    </strong>

                                    <small>
                                        {lesson.instructor_position}
                                    </small>

                                </div>

                                <div className="journal-card-footer">

                                    <div className="journal-card-meta">

                                        <span>
                                            Курсантов: {
                                                lesson.participants.length
                                            }
                                        </span>

                                        {photos > 0 && (
                                            <span>
                                                Фото: {photos}
                                            </span>
                                        )}

                                        {videos > 0 && (
                                            <span>
                                                Видео: {videos}
                                            </span>
                                        )}

                                    </div>

                                    <div className="journal-card-actions">
                                        <button
                                            type="button"
                                            className="journal-details-button"
                                            onClick={() => setSelectedLessonId(lesson.id)}
                                        >
                                            Подробнее →
                                        </button>
                                        {canRegister && (
                                            <button
                                                type="button"
                                                className="journal-secondary-button"
                                                onClick={() => setEditingLessonId(lesson.id)}
                                            >
                                                Редактировать
                                            </button>
                                        )}
                                    </div>

                                </div>

                            </article>
                        );
                    })}

                </div>
            )}

            {selectedLessonId && (
                <TrainingLessonDetails lessonId={selectedLessonId} role={role} onClose={() => setSelectedLessonId(null)} onChanged={message => { setWarning(message || ""); void loadLessons(); }} />
            )}
            {editingLessonId && (
                <TrainingLessonEdit
                    lessonId={editingLessonId}
                    onClose={() => setEditingLessonId(null)}
                    onUpdated={warningMessage => {
                        setEditingLessonId(null);
                        setWarning(warningMessage || "Занятие успешно обновлено.");
                        void loadLessons();
                    }}
                />
            )}
            {showForm && (
                <TrainingLessonForm
                    onClose={() => setShowForm(false)}
                    onRegistered={() => {
                        setShowForm(false);
                        void loadLessons();
                    }}
                />
            )}

        </div>
    );
}

export default function TrainingJournal(props: Parameters<typeof EnabledTrainingJournal>[0]) {
  return KMB_ENABLED ? <EnabledTrainingJournal {...props} /> : null;
}
