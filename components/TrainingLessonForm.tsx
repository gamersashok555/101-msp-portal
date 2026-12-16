
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";

type Instructor = {
    id: string;
    full_name: string;
    rank: string | null;
    position: string | null;
    unit: string | null;
};

type Subject = {
    id: number;
    name: string;
};

type Cadet = {
    enrollment_id: string;
    personnel_id: string;
    full_name: string;
    rank: string | null;
    status: string;
    enrolled_at: string;
};

type FormData = {
    instructor: Instructor;
    subjects: Subject[];
    cadets: Cadet[];
    role: string;
};

type Photo = {
    id: string;
    file: File;
    comment: string;
};

type Video = {
    id: string;
    url: string;
    comment: string;
};

type Evidence = {
    type: "photo" | "video";
    file_path?: string;
    file_name?: string;
    url?: string;
    comment: string;
};

type Props = {
    onClose: () => void;
    onRegistered: () => void;
};

const BUCKET = "training-evidence";

const ALLOWED_TYPES = [
    "image/png",
    "image/jpeg",
    "image/webp"
];

const MAX_SIZE = 10 * 1024 * 1024;

function localDate() {
    const date = new Date();

    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
}

function errorMessage(error: unknown) {
    return (error as { message?: string })?.message
        || "Произошла неизвестная ошибка";
}

function validVideoUrl(value: string) {
    try {
        const url = new URL(value.trim());

        return (
            url.protocol === "https:" &&
            !url.username &&
            !url.password &&
            !/(^|\.)discord(app)?\.(com|net)$/i
                .test(url.hostname) &&
            url.hostname !== "discord.gg"
        );
    } catch {
        return false;
    }
}

export default function TrainingLessonForm({
    onClose,
    onRegistered
}: Props) {
    const [data, setData] = useState<FormData | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const [date, setDate] = useState(localDate());
    const [subjectId, setSubjectId] = useState("");
    const [title, setTitle] = useState("");
    const [lessonType, setLessonType] =
        useState("Теоретическое");

    const [content, setContent] = useState("");
    const [notes, setNotes] = useState("");

    const [cadetSearch, setCadetSearch] = useState("");
    const [selected, setSelected] = useState<string[]>([]);

    const [photos, setPhotos] = useState<Photo[]>([]);
    const [videos, setVideos] = useState<Video[]>([]);

    useEffect(() => {
        let active = true;

        async function loadForm() {
            try {
                const { data, error } = await supabase.rpc(
                    "get_training_lesson_form_data"
                );

                if (error) throw error;

                if (active) {
                    setData(data as FormData);
                }
            } catch (err) {
                if (active) {
                    setError(errorMessage(err));
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        void loadForm();

        return () => {
            active = false;
        };
    }, []);

    const availableCadets = (data?.cadets || [])
        .filter(cadet => cadet.enrolled_at <= date);

    const filteredCadets = availableCadets.filter(cadet =>
        [
            cadet.full_name,
            cadet.rank,
            cadet.status
        ].join(" ").toLowerCase().includes(
            cadetSearch.trim().toLowerCase()
        )
    );

    function toggleCadet(id: string) {
        setSelected(previous =>
            previous.includes(id)
                ? previous.filter(item => item !== id)
                : [...previous, id]
        );
    }

    function changeDate(value: string) {
        setDate(value);

        setSelected(previous =>
            previous.filter(id =>
                data?.cadets.some(cadet =>
                    cadet.enrollment_id === id &&
                    cadet.enrolled_at <= value
                )
            )
        );
    }

    function addPhotos(files: FileList | null) {
        if (!files) return;

        setError("");

        const incoming = Array.from(files);

        if (photos.length + incoming.length > 5) {
            setError(
                "Можно прикрепить не более пяти фотографий"
            );
            return;
        }

        for (const file of incoming) {
            if (!ALLOWED_TYPES.includes(file.type)) {
                setError(
                    `Недопустимый формат файла: ${file.name}`
                );
                return;
            }

            if (file.size < 1 || file.size > MAX_SIZE) {
                setError(
                    `Некорректный размер файла: ${file.name}`
                );
                return;
            }
        }

        setPhotos(previous => [
            ...previous,
            ...incoming.map(file => ({
                id: crypto.randomUUID(),
                file,
                comment: ""
            }))
        ]);
    }

    function addVideo() {
        if (videos.length >= 5) return;

        setVideos(previous => [
            ...previous,
            {
                id: crypto.randomUUID(),
                url: "",
                comment: ""
            }
        ]);
    }

    function validate() {
        if (!data) {
            return "Данные формы не загружены";
        }

        if (!date || date > localDate()) {
            return "Укажите корректную дату занятия";
        }

        if (!subjectId) {
            return "Выберите учебную дисциплину";
        }

        if (!title.trim() || title.trim().length > 300) {
            return "Укажите тему занятия";
        }

        if (selected.length === 0) {
            return "Выберите хотя бы одного курсанта";
        }

        if (!content.trim() ||
            content.trim().length > 10000) {
            return "Укажите содержание занятия";
        }

        if (photos.length + videos.length === 0) {
            return "Прикрепите хотя бы одно доказательство";
        }

        if (videos.some(video =>
            !validVideoUrl(video.url)
        )) {
            return "Проверьте ссылки на видеозаписи";
        }

        return "";
    }

    async function registerLesson(event: FormEvent) {
        event.preventDefault();

        if (saving) return;

        setError("");

        const validationError = validate();

        if (validationError) {
            setError(validationError);
            return;
        }

        setSaving(true);

        const uploadedPaths: string[] = [];
        const evidence: Evidence[] = [];

        let registered = false;

        try {
            const {
                data: authData,
                error: authError
            } = await supabase.auth.getUser();

            if (authError) throw authError;

            if (!authData.user) {
                throw new Error(
                    "Необходима авторизация"
                );
            }

            const userId = authData.user.id;

            for (const photo of photos) {
                const extension =
                    photo.file.type === "image/png"
                        ? "png"
                        : photo.file.type === "image/webp"
                            ? "webp"
                            : "jpg";

                const path =
                    `${userId}/${crypto.randomUUID()}.${extension}`;

                const { error: uploadError } =
                    await supabase.storage
                        .from(BUCKET)
                        .upload(path, photo.file, {
                            contentType: photo.file.type,
                            upsert: false
                        });

                if (uploadError) throw uploadError;

                uploadedPaths.push(path);

                evidence.push({
                    type: "photo",
                    file_path: path,
                    file_name: photo.file.name,
                    comment: photo.comment.trim()
                });
            }

            for (const video of videos) {
                evidence.push({
                    type: "video",
                    url: video.url.trim(),
                    comment: video.comment.trim()
                });
            }

            const { error: registerError } =
                await supabase.rpc(
                    "register_training_lesson",
                    {
                        p_subject_id: Number(subjectId),
                        p_lesson_date: date,
                        p_title: title.trim(),
                        p_lesson_type: lessonType,
                        p_content: content.trim(),
                        p_enrollment_ids: selected,
                        p_evidence: evidence,
                        p_notes: notes.trim() || null
                    }
                );

            if (registerError) throw registerError;

            registered = true;

        } catch (err) {
            let message = errorMessage(err);

            if (!registered && uploadedPaths.length > 0) {
                try {
                    const { error: cleanupError } =
                        await supabase.storage
                            .from(BUCKET)
                            .remove(uploadedPaths);

                    if (cleanupError) {
                        message +=
                            ". Не удалось очистить загруженные файлы.";
                    }
                } catch {
                    message +=
                        ". Не удалось очистить загруженные файлы.";
                }
            }

            setError(message);

        } finally {
            setSaving(false);
        }

        if (registered) {
            onRegistered();
        }
    }

    return (
        <div className="journal-form-overlay">

            <div className="journal-form-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="journal-form-title">

                <div className="journal-form-header">
                    <div>
                        <h2 id="journal-form-title">
                            Регистрация занятия
                        </h2>

                        <p>
                            Сведения о проведённом
                            учебном занятии
                        </p>
                    </div>

                    <button
                        type="button"
                        className="journal-close-button"
                        onClick={onClose}
                        disabled={saving}
                        aria-label="Закрыть"
                    >
                        ×
                    </button>
                </div>

                {error && (
                    <div className="journal-error">
                        {error}
                    </div>
                )}

                {loading ? (
                    <div className="journal-empty">
                        Загрузка формы...
                    </div>
                ) : data ? (
                    <form
                        className="journal-registration-form"
                        onSubmit={registerLesson}
                    >
                        <fieldset disabled={saving}>

                            <div className="journal-author-panel">
                                <small>Инструктор</small>

                                <strong>
                                    {data.instructor.rank}{" "}
                                    {data.instructor.full_name}
                                </strong>

                                <span>
                                    {data.instructor.position}
                                </span>

                                <small>
                                    {data.instructor.unit}
                                </small>
                            </div>

                            <div className="journal-form-grid">

                                <label>
                                    Дата проведения *

                                    <input
                                        type="date"
                                        value={date}
                                        max={localDate()}
                                        required
                                        onChange={e =>
                                            changeDate(e.target.value)
                                        }
                                    />
                                </label>

                                <label>
                                    Учебная дисциплина *

                                    <select
                                        value={subjectId}
                                        required
                                        onChange={e =>
                                            setSubjectId(e.target.value)
                                        }
                                    >
                                        <option value="">
                                            Выберите дисциплину
                                        </option>

                                        {data.subjects.map(subject => (
                                            <option
                                                key={subject.id}
                                                value={subject.id}
                                            >
                                                {subject.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                            </div>

                            <label>
                                Тема занятия *

                                <input
                                    value={title}
                                    maxLength={300}
                                    required
                                    placeholder="Введите тему занятия"
                                    onChange={e =>
                                        setTitle(e.target.value)
                                    }
                                />
                            </label>

                            <label>
                                Вид занятия *

                                <select
                                    value={lessonType}
                                    onChange={e =>
                                        setLessonType(e.target.value)
                                    }
                                >
                                    <option>Теоретическое</option>
                                    <option>Практическое</option>
                                    <option>Комбинированное</option>
                                </select>
                            </label>

                            <section className="journal-form-section">

                                <h3>Присутствовавшие курсанты *</h3>

                                <input
                                    placeholder="Поиск курсанта..."
                                    value={cadetSearch}
                                    onChange={e =>
                                        setCadetSearch(e.target.value)
                                    }
                                />

                                <div className="journal-cadet-actions">

                                    <button
                                        type="button"
                                        className="journal-secondary-button"
                                        onClick={() =>
                                            setSelected(previous =>
                                                Array.from(new Set([
                                                    ...previous,
                                                    ...filteredCadets.map(
                                                        cadet =>
                                                            cadet.enrollment_id
                                                    )
                                                ]))
                                            )
                                        }
                                    >
                                        Выбрать отображаемых
                                    </button>

                                    <button
                                        type="button"
                                        className="journal-secondary-button"
                                        onClick={() => setSelected([])}
                                    >
                                        Снять выбор
                                    </button>

                                </div>

                                <div className="journal-cadet-list">

                                    {filteredCadets.length === 0 && (
                                        <p>Курсанты не найдены</p>
                                    )}

                                    {filteredCadets.map(cadet => (
                                        <label
                                            key={cadet.enrollment_id}
                                            className="journal-cadet-option"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={selected.includes(
                                                    cadet.enrollment_id
                                                )}
                                                onChange={() =>
                                                    toggleCadet(
                                                        cadet.enrollment_id
                                                    )
                                                }
                                            />

                                            <div>
                                                <strong>
                                                    {cadet.full_name}
                                                </strong>

                                                <small>
                                                    {cadet.rank}
                                                    {" · "}
                                                    {cadet.status}
                                                </small>
                                            </div>

                                        </label>
                                    ))}

                                </div>

                                <small className="journal-muted">
                                    Выбрано курсантов: {selected.length}
                                </small>

                            </section>

                            <label>
                                Содержание занятия *

                                <textarea
                                    value={content}
                                    rows={5}
                                    required
                                    maxLength={10000}
                                    placeholder="Что было изучено и отработано..."
                                    onChange={e =>
                                        setContent(e.target.value)
                                    }
                                />
                            </label>

                            <section className="journal-form-section">

                                <h3>
                                    Доказательства проведения *
                                </h3>

                                <p className="journal-muted">
                                    Прикрепите минимум одну фотографию
                                    или видеозапись.
                                </p>

                                <label className="journal-upload-zone">

                                    <strong>
                                        Прикрепить фотографии
                                    </strong>

                                    <small>
                                        PNG, JPG, WEBP
                                    </small>

                                    <small>
                                        До 5 файлов по 10 МБ
                                    </small>

                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        multiple
                                        disabled={photos.length >= 5}
                                        onChange={e => {
                                            addPhotos(e.target.files);
                                            e.target.value = "";
                                        }}
                                    />

                                </label>

                                {photos.map(photo => (
                                    <div
                                        className="journal-evidence-item"
                                        key={photo.id}
                                    >
                                        <div className="journal-evidence-top">

                                            <div>
                                                <strong>
                                                    {photo.file.name}
                                                </strong>

                                                <small>
                                                    {(photo.file.size /
                                                        1024 / 1024
                                                    ).toFixed(2)} МБ
                                                </small>
                                            </div>

                                            <button
                                                type="button"
                                                className="journal-remove-button"
                                                onClick={() =>
                                                    setPhotos(previous =>
                                                        previous.filter(
                                                            item =>
                                                                item.id !== photo.id
                                                        )
                                                    )
                                                }
                                            >
                                                Удалить
                                            </button>

                                        </div>

                                        <input
                                            placeholder="Пояснение к фотографии"
                                            maxLength={2000}
                                            value={photo.comment}
                                            onChange={e =>
                                                setPhotos(previous =>
                                                    previous.map(item =>
                                                        item.id === photo.id
                                                            ? {
                                                                ...item,
                                                                comment: e.target.value
                                                            }
                                                            : item
                                                    )
                                                )
                                            }
                                        />

                                    </div>
                                ))}

                                {videos.map((video, index) => (
                                    <div
                                        className="journal-evidence-item"
                                        key={video.id}
                                    >
                                        <div className="journal-evidence-top">

                                            <strong>
                                                Видеозапись №{index + 1}
                                            </strong>

                                            <button
                                                type="button"
                                                className="journal-remove-button"
                                                onClick={() =>
                                                    setVideos(previous =>
                                                        previous.filter(
                                                            item =>
                                                                item.id !== video.id
                                                        )
                                                    )
                                                }
                                            >
                                                Удалить
                                            </button>

                                        </div>

                                        <input
                                            type="url"
                                            required
                                            placeholder="https://..."
                                            value={video.url}
                                            onChange={e =>
                                                setVideos(previous =>
                                                    previous.map(item =>
                                                        item.id === video.id
                                                            ? {
                                                                ...item,
                                                                url: e.target.value
                                                            }
                                                            : item
                                                    )
                                                )
                                            }
                                        />

                                        <input
                                            placeholder="Пояснение к видеозаписи"
                                            maxLength={2000}
                                            value={video.comment}
                                            onChange={e =>
                                                setVideos(previous =>
                                                    previous.map(item =>
                                                        item.id === video.id
                                                            ? {
                                                                ...item,
                                                                comment: e.target.value
                                                            }
                                                            : item
                                                    )
                                                )
                                            }
                                        />

                                    </div>
                                ))}

                                <button
                                    type="button"
                                    className="journal-secondary-button"
                                    onClick={addVideo}
                                    disabled={videos.length >= 5}
                                >
                                    + Добавить видеозапись
                                </button>

                                <small className="journal-muted">
                                    Фото: {photos.length}/5
                                    {" · "}
                                    Видео: {videos.length}/5
                                </small>

                            </section>

                            <label>
                                Дополнительные примечания

                                <textarea
                                    rows={3}
                                    maxLength={5000}
                                    value={notes}
                                    placeholder="Необязательно"
                                    onChange={e =>
                                        setNotes(e.target.value)
                                    }
                                />
                            </label>

                            <div className="journal-form-actions">

                                <button
                                    type="button"
                                    className="journal-secondary-button"
                                    onClick={onClose}
                                >
                                    Отмена
                                </button>

                                <button
                                    type="submit"
                                    className="journal-primary-button"
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Регистрация занятия..."
                                        : "Зарегистрировать занятие"}
                                </button>

                            </div>

                        </fieldset>
                    </form>
                ) : null}

            </div>
        </div>
    );
}
