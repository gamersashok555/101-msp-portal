"use client";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
type TrainingMaterial = {
    id: string;
    title: string;
    category: string;
    subject_id: number | null;
    created_by: string;
    document_type: string;
    access_level: string;
    description: string | null;
    document_url: string | null;
    file_path: string | null;
    file_name: string | null;
    file_size: number | null;
    mime_type: string | null;
    content: string | null;
    created_at: string;
    updated_at: string;
};
const categories = [
    { name: "Регламент обучения", description: "Порядок проведения КМБ." },
    { name: "Лекционные материалы", description: "Теория учебных дисциплин." },
    { name: "Тактико-технические характеристики", description: "Справочные материалы по игровой технике." },
    { name: "Методические материалы", description: "Материалы для преподавательского состава." },
    { name: "Подготовка к аттестации", description: "Вопросы и материалы для подготовки." },
    { name: "Прочее", description: "Дополнительные учебные материалы." }
];
const typeLabels: Record<string, string> = {
    google: "Документ Google",
    file: "Прикреплённый файл",
    image: "Изображение",
    text: "Текстовый документ",
    link: "Внешняя ссылка"
};
const accessLabels: Record<string, string> = {
    all: "Весь личный состав",
    staff: "Преподавательский состав",

};
function safeUrl(value: string | null) {
    if (!value) return null;
    try {
        const url = new URL(value);
        if (
            url.protocol !== "https:" ||
            url.username ||
            url.password
        ) {
            return null;
        }
        return url.href;
    } catch {
        return null;
    }
}
function getGooglePreview(value: string | null) {
    const validUrl = safeUrl(value);
    if (!validUrl) return null;
    const url = new URL(validUrl);
    if (url.hostname !== "docs.google.com") {
        return null;
    }
    const match = url.pathname.match(
        /^\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/
    );
    if (!match) return null;
    const [, type, id] = match;
    const preview = new URL(
        `https://docs.google.com/${type}/d/${id}/preview`
    );
    const tab = url.searchParams.get("tab");
    const gid = url.searchParams.get("gid");
    if (tab) preview.searchParams.set("tab", tab);
    if (gid) preview.searchParams.set("gid", gid);
    return preview.href;
}
function formatFileSize(size: number | null) {
    if (size === null) return "";
    if (size < 1024) {
        return `${size} Б`;
    }
    if (size < 1024 * 1024) {
        return `${(size / 1024).toFixed(1)} КБ`;
    }
    return `${(size / (1024 * 1024)).toFixed(1)} МБ`;
}
export default function TrainingMaterials({
    role, subjectOnly
}: {
    role: string;
    subjectOnly?: { id: number; name: string };
}) {
    const [documents, setDocuments] =
        useState<TrainingMaterial[]>([]);
    const [activeFolder, setActiveFolder] =
        useState<string | null>(null);
    const [selectedDocument, setSelectedDocument] =
        useState<TrainingMaterial | null>(null);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [previewContent, setPreviewContent] = useState<{id: string; content: string | null} | null>(null);
    const [previewUrl, setPreviewUrl] =
        useState<string | null>(null);
    const [previewLoading, setPreviewLoading] =
        useState(false);
    const [previewError, setPreviewError] =
        useState("");
    const [downloadLoading, setDownloadLoading] =
        useState(false);
    const [subjects, setSubjects] = useState<{id: number; name: string}[]>([]);
    const [subjectFilter, setSubjectFilter] = useState("");
    const [subjectError, setSubjectError] = useState("");
    const canManage = !subjectOnly && ["admin", "officer", "instructor"].includes(role);
    const isStaff = ["admin", "officer", "instructor"].includes(role);
    const visibleCategories = categories.filter(c => isStaff || c.name !== "Методические материалы");
    const [userId, setUserId] = useState<string | null>(null);
    const [subjectId, setSubjectId] = useState("");
    useEffect(() => {
        let cancelled = false;
        supabase.auth.getUser().then(({data}) => { if (!cancelled) setUserId(data.user?.id || null); });
        return () => { cancelled = true; };
    }, [role]);
    function canEdit(doc: TrainingMaterial) {
        return !subjectOnly && (role === "admin" || role === "officer" || (role === "instructor" && userId === doc.created_by));
    }
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<TrainingMaterial | null>(null);
    const [title, setTitle] = useState("");
    const [category, setCategory] = useState("");
    const [kind, setKind] = useState("google");
    const [access, setAccess] = useState("all");
    const [description, setDescription] = useState("");
    const [url, setUrl] = useState("");
    const [content, setContent] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [formError, setFormError] = useState("");
    const [notice, setNotice] = useState("");
    const [warning, setWarning] = useState("");
    const mimeTypes: Record<string, string> = {
        pdf: "application/pdf", doc: "application/msword",
        docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        txt: "text/plain", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp"
    };
    function message(e: unknown) {
        return e && typeof e === "object" && "message" in e ? String(e.message) : "Неизвестная ошибка";
    }
    async function openForm(doc: TrainingMaterial | null = null) {
        if (!canManage || busy || (doc && !canEdit(doc))) return;
        if (doc?.document_type === "text") {
            setBusy(true); setWarning("");
            try {
                const { data, error } = await supabase.from("training_materials")
                    .select("content").eq("id", doc.id).eq("updated_at", doc.updated_at)
                    .abortSignal(AbortSignal.timeout(15000)).single();
                if (error || !data) throw error || new Error("Материал недоступен");
                doc = { ...doc, content: data.content };
            } catch (e) {
                setWarning("Не удалось загрузить содержание для редактирования. " + message(e));
                return;
            } finally { setBusy(false); }
        }
        setEditing(doc); setTitle(doc?.title || "");
        const folder = doc?.category || activeFolder || categories[0].name;
        setCategory(folder); setKind(doc?.document_type || "google");
        setAccess(doc?.access_level || "all"); setSubjectId(doc?.subject_id == null ? "" : String(doc.subject_id));
        setDescription(doc?.description || ""); setUrl(doc?.document_url || "");
        setContent(doc?.content || ""); setFile(null); setFormError("");
        setNotice(""); setWarning(""); setFormOpen(true);
    }
    async function cleanup(path: string) {
        try {
            // Never remove a file still referenced by a document.
            const { data, error } = await supabase.from("training_materials").select("id").eq("file_path", path).limit(1);
            if (error) throw error;
            if (data?.length) return;
            const result = await supabase.storage.from("training-materials").remove([path]);
            if (result.error) throw result.error;
            if (!result.data?.length) throw new Error("Файл не удалён или отсутствуют права");
        } catch (e) {
            setWarning("Не удалось подтвердить очистку хранилища: " + path + ". " + message(e));
        }
    }
    async function saveDocument(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!canManage || busy || (editing && !canEdit(editing))) return;
        setFormError(""); setWarning(""); setNotice("");
        if (!title.trim() || !categories.some(c => c.name === category)) {
            setFormError("Укажите название и категорию."); return;
        }
        const isFile = kind === "file" || kind === "image";
        const keepFile = isFile && !file && editing?.document_type === kind && !!editing.file_path;
        const validUrl = safeUrl(url.trim());
        if ((kind === "google" || kind === "link") && (!validUrl || (kind === "google" && !getGooglePreview(validUrl)))) {
            setFormError("Укажите корректную HTTPS-ссылку на документ выбранного типа."); return;
        }
        if (kind === "text" && !content.trim()) { setFormError("Введите содержание."); return; }
        if (isFile && !file && !keepFile) { setFormError("Выберите файл."); return; }
        const ext = file?.name.split(".").pop()?.toLowerCase() || "";
        const mime = mimeTypes[ext];
        if (isFile && file && (!mime || (kind === "image") !== mime.startsWith("image/") || file.size <= 0 || file.size > 20971520)) {
            setFormError("Недопустимый формат или размер файла (максимум 20 МБ)."); return;
        }
        setBusy(true);
        let uploaded: string | null = null;
        let committed = false;
        try {
            if (isFile && file) {
                const { data: auth, error: authError } = await supabase.auth.getUser();
                if (authError || !auth.user) throw new Error("Необходима авторизация");
                uploaded = `${auth.user.id}/${crypto.randomUUID()}.${ext}`;
                const result = await supabase.storage.from("training-materials").upload(uploaded, file, { contentType: mime, upsert: false });
                if (result.error) throw result.error;
            }
            const payload = {
                title: title.trim(), category, document_type: kind,
                access_level: access, subject_id: subjectId ? Number(subjectId) : null,
                description: description.trim() || null,
                document_url: kind === "google" || kind === "link" ? validUrl : null,
                content: kind === "text" ? content.trim() : null,
                file_path: isFile ? uploaded || editing?.file_path || null : null,
                file_name: isFile ? file?.name || editing?.file_name || null : null,
                file_size: isFile ? file?.size ?? editing?.file_size ?? null : null,
                mime_type: isFile ? (file ? mime : editing?.mime_type || null) : null
            };
            const query = editing ? supabase.from("training_materials").update(payload).eq("id", editing.id).eq("updated_at", editing.updated_at) : supabase.from("training_materials").insert(payload);
            const result = await query.select("id").single();
            if (result.error) throw result.error;
            committed = true;
            setFormOpen(false); setActiveFolder(category); setSearch(""); setSubjectFilter("");
            setNotice(editing ? "Материал обновлён." : "Материал добавлен.");
            if (editing?.file_path && editing.file_path !== payload.file_path) await cleanup(editing.file_path);
            await loadDocuments();
        } catch (e) {
            setFormError(message(e));
            if (uploaded && !committed) await cleanup(uploaded);
        } finally { setBusy(false); }
    }
    async function removeDocument(doc: TrainingMaterial) {
        if (!canEdit(doc) || busy || !window.confirm(`Удалить «${doc.title}»? Прикреплённый файл также будет удалён. Оригинал Google не изменится.`)) return;
        setBusy(true); setNotice(""); setWarning("");
        try {
            const result = await supabase.from("training_materials").delete().eq("id", doc.id).eq("updated_at", doc.updated_at).select("id").single();
            if (result.error) throw result.error;
            setNotice("Материал удалён.");
            if (doc.file_path) await cleanup(doc.file_path);
            await loadDocuments();
        } catch (e) { setWarning(message(e)); } finally { setBusy(false); }
    }


    useEffect(() => {
        let cancelled = false;
        async function loadSubjects() {
            setSubjectError("");
            const { data, error } = await supabase.from("training_subjects")
                .select("id,name").order("sort_order");
            if (cancelled) return;
            if (error) { setSubjects([]); setSubjectError("Не удалось загрузить список дисциплин."); }
            else setSubjects(data || []);
        }
        loadSubjects();
        return () => { cancelled = true; };
    }, [role]);
    async function loadDocuments() {
        setLoading(true);
        setError("");
        try {
            const { data, error } = await supabase
                .from("training_materials")
                .select("id,title,category,subject_id,created_by,document_type,access_level,description,document_url,file_path,file_name,file_size,mime_type,created_at,updated_at")
                .abortSignal(AbortSignal.timeout(15000))
                .order("created_at", {
                    ascending: false
                });
            if (error) throw error;
            setDocuments((data || []).filter(doc => isStaff || (doc.category !== "Методические материалы" && doc.access_level === "all")).map(doc => ({ ...doc, content: null })));
        } catch {
            setError(
                "Не удалось загрузить учебные материалы."
            );
        } finally {
            setLoading(false);
        }
    }
    useEffect(() => {
        loadDocuments();
    }, [role]);
    useEffect(() => {
        let cancelled = false;
        setPreviewContent(null);
        setPreviewUrl(null);
        setPreviewError("");
        setPreviewLoading(false);
        if (!selectedDocument) return;
        const document = selectedDocument;
        async function preparePreview() {
            if (document.document_type === "text") {
                setPreviewLoading(true);
                try {
                    const { data, error } = await supabase.from("training_materials")
                        .select("content").eq("id", document.id).eq("updated_at", document.updated_at)
                        .abortSignal(AbortSignal.timeout(15000)).single();
                    if (error || !data) throw error || new Error("Материал недоступен");
                    if (!cancelled) setPreviewContent({ id: document.id, content: data.content });
                } catch {
                    if (!cancelled) setPreviewError("Не удалось загрузить содержание. Закройте материал и попробуйте снова.");
                } finally { if (!cancelled) setPreviewLoading(false); }
                return;
            }
            if (document.document_type === "google") {
                setPreviewUrl(
                    getGooglePreview(document.document_url)
                );
                return;
            }
            const isPreviewable =
                document.document_type === "image" ||
                (
                    document.document_type === "file" &&
                    document.mime_type === "application/pdf"
                );
            if (!isPreviewable || !document.file_path) {
                return;
            }
            setPreviewLoading(true);
            try {
                const { data, error } = await supabase.storage
                    .from("training-materials")
                    .createSignedUrl(
                        document.file_path,
                        300
                    );
                if (error) throw error;
                if (!cancelled) {
                    setPreviewUrl(data.signedUrl);
                }
            } catch {
                if (!cancelled) {
                    setPreviewError(
                        "Не удалось загрузить файл для просмотра."
                    );
                }
            } finally {
                if (!cancelled) {
                    setPreviewLoading(false);
                }
            }
        }
        preparePreview();
        return () => {
            cancelled = true;
        };
    }, [selectedDocument]);
    useEffect(() => {
        function handleEscape(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setSelectedDocument(null);
            }
        }
        window.addEventListener("keydown", handleEscape);
        return () => {
            window.removeEventListener(
                "keydown",
                handleEscape
            );
        };
    }, []);
    const filteredDocuments = documents.filter(
        (document) =>
            (isStaff || (document.category !== "Методические материалы" && document.access_level === "all")) &&
            (subjectOnly ? document.subject_id === subjectOnly.id : document.category === activeFolder) &&
            (!subjectFilter || String(document.subject_id) === subjectFilter) &&
            (
                document.title +
                " " +
                (document.description || "")
            )
                .toLowerCase()
                .includes(search.toLowerCase().trim())
    );
    function openFolder(category: string) {
        setActiveFolder(category);
        setSearch("");
        setSubjectFilter("");
    }
    function closeFolder() {
        setActiveFolder(null);
        setSearch("");
        setSubjectFilter("");
    }
    async function downloadFile(document: TrainingMaterial) {
        if (!document.file_path || downloadLoading) return;
        setDownloadLoading(true);
        setPreviewError("");
        try {
            const { data, error } = await supabase.storage
                .from("training-materials")
                .download(document.file_path);
            if (error) throw error;
            const url = URL.createObjectURL(data);
            const link = window.document.createElement("a");
            link.href = url;
            link.download = document.file_name || document.title;
            window.document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(
                () => URL.revokeObjectURL(url),
                1000
            );
        } catch {
            setPreviewError(
                "Не удалось скачать файл."
            );
        } finally {
            setDownloadLoading(false);
        }
    }
    return (
        <div className="normative-container">
            <div className="normative-header">
                <h2>Учебные материалы</h2>
                <p>
                    Учебные и методические
                    материалы 101-го гвардейского
                    мотострелкового полка.
                </p>
            </div>
            {notice && <div className="report-success">{notice}</div>}
            {warning && <div className="report-error">{warning}</div>}
            {error && (
                <div className="report-error">
                    {error}
                    <button
                        className="report-secondary-button"
                        onClick={loadDocuments}
                    >
                        Повторить
                    </button>
                </div>
            )}
            {!activeFolder && !subjectOnly ? (
                <div className="normative-folders">
                    {visibleCategories.map((category) => (
                        <button
                            key={category.name}
                            className="normative-folder"
                            onClick={() =>
                                openFolder(category.name)
                            }
                        >
                            <svg
                                className="normative-folder-icon"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
                            </svg>
                            <div className="service-folder-info">
                                <strong>{category.name}</strong>
                                <small>
                                    {category.description}
                                </small>
                            </div>
                            <span className="normative-arrow">
                                ›
                            </span>
                        </button>
                    ))}
                </div>
            ) : (
                <div className="normative-folder-content">
                    {!subjectOnly && <button
                        className="normative-back"
                        onClick={closeFolder}
                    >
                        ← Назад к папкам
                    </button>}
                    <div className="normative-section-header">
                        <h3>{subjectOnly?.name || activeFolder}</h3>
                        {canManage && <button className="report-primary-button" disabled={busy || loading} onClick={() => openForm()}>+ Добавить материал</button>}
                    </div>
                    <input
                        className="normative-search"
                        type="text"
                        placeholder="Поиск документа..."
                        value={search}
                        onChange={(e) =>
                            setSearch(e.target.value)
                        }
                    />
                    {!subjectOnly && <select className="normative-search" aria-label="Учебная дисциплина" value={subjectFilter} onChange={e => setSubjectFilter(e.target.value)}>
                        <option value="">Все дисциплины</option>
                        {subjects.map(subject => <option key={subject.id} value={String(subject.id)}>{subject.name}</option>)}
                    </select>}
                    {subjectError && <div className="report-error">{subjectError}</div>}
                    {loading ? (
                        <div className="normative-empty">
                            Загрузка документов...
                        </div>
                    ) : error ? (
                        <div className="normative-empty">
                            Не удалось загрузить документы.
                        </div>
                    ) : filteredDocuments.length === 0 ? (
                        <div className="normative-empty">
                            {(search || subjectFilter)
                                ? "Документы не найдены"
                                : "Нет доступных материалов"}
                        </div>
                    ) : (
                        <div className="normative-document-list">
                            {filteredDocuments.map((document) => (
                                <div key={document.id} className="normative-document-row">
                                <button
                                    className="normative-document service-document-card"
                                    onClick={() =>
                                        setSelectedDocument(document)
                                    }
                                >
                                    <svg
                                        className="normative-document-icon"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.5"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    >
                                        {document.document_type === "image" ? (
                                            <>
                                                <rect
                                                    x="3"
                                                    y="3"
                                                    width="18"
                                                    height="18"
                                                    rx="2"
                                                />
                                                <circle
                                                    cx="8.5"
                                                    cy="8.5"
                                                    r="1.5"
                                                />
                                                <path d="m21 15-5-5L5 21" />
                                            </>
                                        ) : (
                                            <>
                                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                                                <path d="M14 2v6h6" />
                                                <path d="M8 13h8M8 17h8" />
                                            </>
                                        )}
                                    </svg>
                                    <div className="normative-document-info">
                                        <strong>
                                            {document.title}
                                        </strong>
                                        {document.description && (
                                            <p>
                                                {document.description}
                                            </p>
                                        )}
                                        <small>
                                            {typeLabels[
                                                document.document_type
                                            ] || "Документ"}
                                            {document.file_size !== null &&
                                                ` · ${formatFileSize(
                                                    document.file_size
                                                )}`}
                                        </small>
                                        {document.subject_id !== null && <small>{subjects.find(s => s.id === document.subject_id)?.name || "Учебная дисциплина"}</small>}
                                        {canManage &&
                                            document.access_level !== "all" && (
                                                <span className="service-access-label">
                                                    {accessLabels[
                                                        document.access_level
                                                    ]}
                                                </span>
                                            )}
                                    </div>
                                    <span className="normative-external">
                                        ›
                                    </span>
                                </button>
                                {canEdit(document) && <div className="normative-document-actions">
                                    <button className="normative-edit-button" title="Редактировать" disabled={busy} onClick={() => openForm(document)}>✎</button>
                                    <button className="normative-delete-button" title="Удалить" disabled={busy} onClick={() => removeDocument(document)}>×</button>
                                </div>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
            {formOpen && canManage && (
                <div className="normative-modal-overlay" onClick={() => !busy && setFormOpen(false)}>
                    <div className="normative-modal" role="dialog" aria-modal="true" aria-labelledby="training-form-title" onClick={e => e.stopPropagation()}>
                        <div className="normative-modal-header"><h3 id="training-form-title">{editing ? "Редактирование материала" : "Добавление учебного материала"}</h3><button className="normative-modal-close" disabled={busy} onClick={() => setFormOpen(false)}>×</button></div>
                        <form className="report-fields" onSubmit={saveDocument}>
                            <fieldset disabled={busy} className="service-form-fields">
                                <label>Название материала<input required maxLength={300} value={title} onChange={e => setTitle(e.target.value)} autoFocus /></label>
                                <label>Категория<select value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c.name}>{c.name}</option>)}</select></label>
                                <label>Учебная дисциплина<select value={subjectId} onChange={e => setSubjectId(e.target.value)}><option value="">Без привязки</option>{subjects.map(s => <option key={s.id} value={String(s.id)}>{s.name}</option>)}{subjectId && !subjects.some(s => String(s.id) === subjectId) && <option value={subjectId}>Текущая дисциплина</option>}</select></label>
                                <label>Тип материала<select value={kind} onChange={e => { setKind(e.target.value); setFile(null); }}>{Object.entries(typeLabels).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                                {(kind === "google" || kind === "link") && <label>Ссылка<input type="url" required value={url} onChange={e => setUrl(e.target.value)} placeholder="https://..." /></label>}
                                {(kind === "file" || kind === "image") && <label>Файл<input key={kind} type="file" accept={kind === "image" ? ".png,.jpg,.jpeg,.webp" : ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"} onChange={e => setFile(e.target.files?.[0] || null)} /><small>Максимум 20 МБ. {editing?.document_type === kind && editing.file_name ? `Текущий файл: ${editing.file_name}. Оставьте поле пустым, чтобы сохранить его.` : ""}</small></label>}
                                {kind === "text" && <label>Содержание<textarea required rows={8} value={content} onChange={e => setContent(e.target.value)} /></label>}
                                <label>Уровень доступа<select value={access} onChange={e => setAccess(e.target.value)}>{Object.entries(accessLabels).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                                <label>Описание (необязательно)<textarea rows={3} maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} /></label>
                            </fieldset>
                            {formError && <div className="report-error">{formError}</div>}
                            {warning && <div className="report-error">{warning}</div>}
                            <div className="report-form-actions"><button type="button" className="report-secondary-button" disabled={busy} onClick={() => setFormOpen(false)}>Отмена</button><button type="submit" className="report-primary-button" disabled={busy}>{busy ? "Сохранение..." : "Сохранить"}</button></div>
                        </form>
                    </div>
                </div>
            )}
            {selectedDocument && (
                <div
                    className="normative-modal-overlay"
                    onClick={() => setSelectedDocument(null)}
                >
                    <div
                        className="service-preview-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="service-preview-title"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="service-preview-header">
                            <div>
                                <h3 id="service-preview-title">
                                    {selectedDocument.title}
                                </h3>
                                <small>
                                    {typeLabels[
                                        selectedDocument.document_type
                                    ]}
                                </small>
                            </div>
                            <button
                                className="normative-modal-close"
                                onClick={() =>
                                    setSelectedDocument(null)
                                }
                                aria-label="Закрыть"
                            >
                                ×
                            </button>
                        </div>
                        {selectedDocument.description && (
                            <div className="service-preview-description">
                                {selectedDocument.description}
                            </div>
                        )}
                        {previewError && (
                            <div className="report-error">
                                {previewError}
                            </div>
                        )}
                        {previewLoading ? (
                            <div className="normative-empty">
                                Загрузка материала...
                            </div>
                        ) : selectedDocument.document_type === "text" ? (
                            <div className="service-text-preview">
                                {previewContent?.id === selectedDocument.id ? previewContent.content : null}
                            </div>
                        ) : selectedDocument.document_type === "image" &&
                            previewUrl ? (
                            <div className="service-image-preview">
                                <img
                                    src={previewUrl}
                                    alt={selectedDocument.title}
                                />
                            </div>
                        ) : previewUrl &&
                            (
                                selectedDocument.document_type === "google" ||
                                selectedDocument.mime_type === "application/pdf"
                            ) ? (
                            <iframe
                                className="service-document-preview"
                                src={previewUrl}
                                title={selectedDocument.title}
                                referrerPolicy="no-referrer"
                            />
                        ) : (
                            <div className="service-file-preview">
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.2"
                                >
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                                    <path d="M14 2v6h6" />
                                </svg>
                                <strong>
                                    {selectedDocument.file_name ||
                                        selectedDocument.title}
                                </strong>
                                <small>
                                    {formatFileSize(
                                        selectedDocument.file_size
                                    )}
                                </small>
                                <p>
                                    Используйте кнопку ниже
                                    для открытия или скачивания.
                                </p>
                            </div>
                        )}
                        {selectedDocument.document_type === "google" && (
                            <div className="service-preview-note">
                                Если документ не отображается,
                                откройте его в Google.
                                Доступ определяется настройками
                                исходного документа.
                            </div>
                        )}
                        <div className="service-preview-actions">
                            {selectedDocument.file_path && (
                                <button
                                    className="report-primary-button"
                                    onClick={() =>
                                        downloadFile(selectedDocument)
                                    }
                                    disabled={downloadLoading}
                                >
                                    {downloadLoading
                                        ? "Скачивание..."
                                        : "↓ Скачать файл"}
                                </button>
                            )}
                            {safeUrl(selectedDocument.document_url) && (
                                <a
                                    className="report-primary-button service-external-link"
                                    href={
                                        safeUrl(
                                            selectedDocument.document_url
                                        )!
                                    }
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    {selectedDocument.document_type === "google"
                                        ? "Открыть в Google ↗"
                                        : "Перейти по ссылке ↗"}
                                </a>
                            )}
                            <button
                                className="report-secondary-button"
                                onClick={() =>
                                    setSelectedDocument(null)
                                }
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