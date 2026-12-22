"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase as signedInSupabase } from "../lib/supabase";
import { publicSupabase } from "../lib/publicSupabase";
import DocumentFolderList, { FolderVisibilityStatus } from "./DocumentFolderList";
import { visibleDocumentFolders } from "../lib/documentFolders";
import { useDocumentFolderVisibility } from "../lib/useDocumentFolderVisibility";

type NormativeDocument = {
    id: string;
    title: string;
    category: string;
    document_url: string;
    description: string | null;
    sort_order: number;
};



export default function NormativeDocuments({
    role
}: {
    role: string;
}) {
    const supabase = role ? signedInSupabase : publicSupabase;
    const visibility = useDocumentFolderVisibility("normative", role);
    const visibleCategories = visibleDocumentFolders("normative", role, visibility.hidden);
    const folderVisible = (name: string) => visibleCategories.some(folder => folder.name === name);
    const [documents, setDocuments] = useState<NormativeDocument[]>([]);
    const [activeFolder, setActiveFolder] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");

    const [modalOpen, setModalOpen] = useState(false);
    const [editingDocument, setEditingDocument] =
        useState<NormativeDocument | null>(null);

    const [title, setTitle] = useState("");
    const [category, setCategory] = useState("Уставы");
    const [documentUrl, setDocumentUrl] = useState("");
    const [description, setDescription] = useState("");

    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState("");
    const [success, setSuccess] = useState("");

    const canManage = ["admin", "officer"].includes(role);

    async function loadDocuments() {
        setLoading(true);
        setError("");

        const { data, error } = await supabase
            .from("normative_documents")
            .select("*")
            .order("sort_order", { ascending: true })
            .order("title", { ascending: true });

        if (error) {
            setError(error.message);
            setLoading(false);
            return;
        }

        setDocuments(data || []);
        setLoading(false);
    }

    useEffect(() => {
        loadDocuments();
    }, []);

    useEffect(() => {
        function handleEscape(event: KeyboardEvent) {
            if (event.key === "Escape" && !saving) {
                setModalOpen(false);
            }
        }

        window.addEventListener("keydown", handleEscape);

        return () => {
            window.removeEventListener("keydown", handleEscape);
        };
    }, [saving]);

    useEffect(() => {
        if (visibility.hidden === null) return;
        const folders = visibleDocumentFolders("normative", role, visibility.hidden);
        if (activeFolder && !folders.some(f => f.name === activeFolder)) {
            setActiveFolder(null); setModalOpen(false); setSearch("");
        }
        if (modalOpen && !folders.some(f => f.name === category)) setModalOpen(false);
    }, [visibility.hidden, role, activeFolder, category, modalOpen]);
    const filteredDocuments = documents.filter(
        (document) =>
            folderVisible(document.category) &&
            document.category === activeFolder &&
            document.title
                .toLowerCase()
                .includes(search.toLowerCase().trim())
    );

    function openFolder(category: string) {
        if (!folderVisible(category)) return;
        setActiveFolder(category);
        setSearch("");
        setSuccess("");
    }

    function closeFolder() {
        setActiveFolder(null);
        setSearch("");
        setSuccess("");
    }

    function openCreateModal() {
        if (!canManage) return;

        setEditingDocument(null);
        setTitle("");
        setCategory(activeFolder || visibleCategories[0]?.name || "");
        setDocumentUrl("");
        setDescription("");
        setFormError("");
        setSuccess("");
        setModalOpen(true);
    }

    function openEditModal(document: NormativeDocument) {
        if (!canManage) return;

        setEditingDocument(document);
        setTitle(document.title);
        setCategory(document.category);
        setDocumentUrl(document.document_url);
        setDescription(document.description || "");
        setFormError("");
        setSuccess("");
        setModalOpen(true);
    }

    function closeModal() {
        if (saving) return;

        setModalOpen(false);
        setFormError("");
    }

    function isValidUrl(value: string) {
        try {
            const url = new URL(value);

            return (
                url.protocol === "https:" &&
                Boolean(url.hostname) &&
                !url.username &&
                !url.password
            );
        } catch {
            return false;
        }
    }

    async function saveDocument(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!canManage || saving) return;

        setFormError("");
        setSuccess("");

        if (!title.trim()) {
            setFormError("Укажите название документа.");
            return;
        }

        if (!folderVisible(category)) {
            setFormError("Выберите корректную категорию.");
            return;
        }

        if (!isValidUrl(documentUrl.trim())) {
            setFormError("Укажите корректную HTTPS-ссылку.");
            return;
        }

        setSaving(true);

        try {
            let sortOrder = editingDocument?.sort_order ?? 0;

            if (
                !editingDocument ||
                editingDocument.category !== category
            ) {
                const { data, error } = await supabase
                    .from("normative_documents")
                    .select("sort_order")
                    .eq("category", category)
                    .order("sort_order", { ascending: false })
                    .limit(1);

                if (error) throw error;

                sortOrder = (data?.[0]?.sort_order ?? 0) + 1;
            }

            const payload = {
                title: title.trim(),
                category,
                document_url: documentUrl.trim(),
                description: description.trim() || null,
                sort_order: sortOrder
            };

            if (editingDocument) {
                const { error } = await supabase
                    .from("normative_documents")
                    .update(payload)
                    .eq("id", editingDocument.id)
                    .select("id")
                    .single();

                if (error) throw error;

                setSuccess("Документ успешно обновлён.");
            } else {
                const { error } = await supabase
                    .from("normative_documents")
                    .insert(payload)
                    .select("id")
                    .single();

                if (error) throw error;

                setSuccess("Документ успешно добавлен.");
            }

            setModalOpen(false);
            setEditingDocument(null);
            setActiveFolder(category);
            setSearch("");

            await loadDocuments();

        } catch (error: unknown) {
            const message =
                typeof error === "object" &&
                error !== null &&
                "message" in error
                    ? String(error.message)
                    : "Не удалось сохранить документ.";

            setFormError(message);
        } finally {
            setSaving(false);
        }
    }

    async function deleteDocument(document: NormativeDocument) {
        if (!canManage || saving) return;

        const confirmed = window.confirm(
            `Удалить документ «${document.title}»?\n\n` +
            "Документ будет удалён из нормативной базы. " +
            "Исходный файл останется без изменений."
        );

        if (!confirmed) return;

        setSaving(true);
        setError("");
        setSuccess("");

        try {
            const { error } = await supabase
                .from("normative_documents")
                .delete()
                .eq("id", document.id)
                .select("id")
                .single();

            if (error) throw error;

            setSuccess("Документ успешно удалён.");

            await loadDocuments();

        } catch (error: unknown) {
            const message =
                typeof error === "object" &&
                error !== null &&
                "message" in error
                    ? String(error.message)
                    : "Не удалось удалить документ.";

            setError(message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="normative-container">

            <div className="normative-header">
                <h2>Нормативная база полка</h2>

                <p>
                    Нормативные и правовые документы
                    Вооружённых Сил СССР
                </p>
            </div>

            {error && (
                <div className="report-error">
                    {error}

                    <button
                        className="report-secondary-button"
                        onClick={loadDocuments}
                        disabled={saving}
                    >
                        Повторить
                    </button>
                </div>
            )}

            {success && (
                <div className="report-success">
                    {success}
                </div>
            )}

            <FolderVisibilityStatus visibility={visibility} />
            {(!activeFolder || !folderVisible(activeFolder)) ? (
                <DocumentFolderList section="normative" role={role} visibility={visibility} onOpen={openFolder} disabled={saving}/>
            ) : (
                <div className="normative-folder-content">

                    <button
                        className="normative-back"
                        onClick={closeFolder}
                        disabled={saving}
                    >
                        ← Назад к папкам
                    </button>

                    <div className="normative-section-header">
                        <h3>{activeFolder}</h3>

                        {canManage && (
                            <button
                                className="report-primary-button"
                                onClick={openCreateModal}
                                disabled={saving || loading}
                            >
                                + Добавить документ
                            </button>
                        )}
                    </div>

                    <input
                        className="normative-search"
                        type="text"
                        placeholder="Поиск документа..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />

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
                            {search
                                ? "Документы не найдены"
                                : "В данной папке нет документов"}
                        </div>
                    ) : (
                        <div className="normative-document-list">

                            {filteredDocuments.map((document) => (
                                <div
                                    key={document.id}
                                    className="normative-document-row"
                                >
                                    <a
                                        className="normative-document"
                                        href={
                                            isValidUrl(document.document_url)
                                                ? document.document_url
                                                : undefined
                                        }
                                        target="_blank"
                                        rel="noopener noreferrer"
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
                                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                                            <path d="M14 2v6h6" />
                                            <path d="M8 13h8M8 17h8" />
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
                                                {document.document_url.startsWith(
                                                    "https://docs.google.com/"
                                                )
                                                    ? "Google Docs"
                                                    : "Внешний документ"}
                                            </small>
                                        </div>

                                        <span className="normative-external">
                                            ↗
                                        </span>
                                    </a>

                                    {canManage && (
                                        <div className="normative-document-actions">

                                            <button
                                                className="normative-edit-button"
                                                title="Редактировать"
                                                aria-label={`Редактировать ${document.title}`}
                                                onClick={() =>
                                                    openEditModal(document)
                                                }
                                                disabled={saving}
                                            >
                                                <svg
                                                    viewBox="0 0 24 24"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    strokeWidth="1.7"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                >
                                                    <path d="m16 3 5 5" />
                                                    <path d="M4 20l4-1L21 6l-4-4L4 15Z" />
                                                </svg>
                                            </button>

                                            <button
                                                className="normative-delete-button"
                                                title="Удалить"
                                                aria-label={`Удалить ${document.title}`}
                                                onClick={() =>
                                                    deleteDocument(document)
                                                }
                                                disabled={saving}
                                            >
                                                <svg
                                                    viewBox="0 0 24 24"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    strokeWidth="1.7"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                >
                                                    <path d="M3 6h18" />
                                                    <path d="M8 6V3h8v3" />
                                                    <path d="M5 6l1 15h12l1-15" />
                                                    <path d="M10 10v7M14 10v7" />
                                                </svg>
                                            </button>

                                        </div>
                                    )}

                                </div>
                            ))}

                        </div>
                    )}

                </div>
            )}

            {modalOpen && canManage && folderVisible(category) && (
                <div
                    className="normative-modal-overlay"
                    onClick={closeModal}
                >
                    <div
                        className="normative-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="normative-modal-title"
                        onClick={(e) => e.stopPropagation()}
                    >

                        <div className="normative-modal-header">
                            <h3 id="normative-modal-title">
                                {editingDocument
                                    ? "Редактирование документа"
                                    : "Добавление нормативного документа"}
                            </h3>

                            <button
                                className="normative-modal-close"
                                onClick={closeModal}
                                disabled={saving}
                                aria-label="Закрыть"
                            >
                                ×
                            </button>
                        </div>

                        <form
                            className="report-fields"
                            onSubmit={saveDocument}
                        >

                            <label>
                                Название документа

                                <input
                                    type="text"
                                    value={title}
                                    onChange={(e) =>
                                        setTitle(e.target.value)
                                    }
                                    placeholder="Введите название"
                                    maxLength={300}
                                    required
                                    disabled={saving}
                                    autoFocus
                                />
                            </label>

                            <label>
                                Категория

                                <select
                                    value={category}
                                    onChange={(e) =>
                                        setCategory(e.target.value)
                                    }
                                    disabled={saving}
                                >
                                    {visibleCategories.map(({ name: item }) => (
                                        <option
                                            key={item}
                                            value={item}
                                        >
                                            {item}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label>
                                Ссылка на документ

                                <input
                                    type="url"
                                    value={documentUrl}
                                    onChange={(e) =>
                                        setDocumentUrl(e.target.value)
                                    }
                                    placeholder="https://docs.google.com/..."
                                    required
                                    disabled={saving}
                                />
                            </label>

                            <label>
                                Описание (необязательно)

                                <textarea
                                    value={description}
                                    onChange={(e) =>
                                        setDescription(e.target.value)
                                    }
                                    placeholder="Краткое описание документа"
                                    rows={4}
                                    maxLength={2000}
                                    disabled={saving}
                                />
                            </label>

                            {formError && (
                                <div className="report-error">
                                    {formError}
                                </div>
                            )}

                            <div className="report-form-actions">

                                <button
                                    type="button"
                                    className="report-secondary-button"
                                    onClick={closeModal}
                                    disabled={saving}
                                >
                                    Отмена
                                </button>

                                <button
                                    type="submit"
                                    className="report-primary-button"
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Сохранение..."
                                        : "Сохранить"}
                                </button>

                            </div>

                        </form>

                    </div>
                </div>
            )}

        </div>
    );
}