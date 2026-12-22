"use client";
import PortalIcon from "./PortalIcon";
import { canManageFolders, methodologicalCategory, permittedDocumentFolders, visibleDocumentFolders, type DocumentSection } from "@/lib/documentFolders";
import type { DocumentFolderVisibility } from "@/lib/useDocumentFolderVisibility";

export function FolderVisibilityStatus({ visibility }: { visibility: DocumentFolderVisibility }) {
  return <>
    {visibility.error && <div className="report-error" role="alert">{visibility.error} <button type="button" className="report-secondary-button" onClick={visibility.refresh} disabled={!!visibility.pending}>Повторить</button></div>}
    {visibility.notice && <div className="report-success" role="status">{visibility.notice}</div>}
  </>;
}

export default function DocumentFolderList({
  section, role, visibility, onOpen, disabled = false,
}: {
  section: DocumentSection; role: string; visibility: DocumentFolderVisibility;
  onOpen: (name: string) => void; disabled?: boolean;
}) {
  if (visibility.hidden === null) return <div className="normative-empty" role="status">{visibility.error ? "Папки недоступны." : "Загрузка папок…"}</div>;
  const admin = canManageFolders(role);
  const visible = visibleDocumentFolders(section, role, visibility.hidden);
  const hidden = admin ? permittedDocumentFolders(section, role).filter(folder => visibility.hidden!.includes(folder.name)) : [];
  const locked = disabled || !!visibility.pending || !!visibility.error;

  return <div className="normative-folders">
    {visible.map(folder => {
      const priority = section === "training" && role === "instructor" && folder.name === methodologicalCategory;
      return <div className={admin ? "document-folder-row document-folder-row-manage" : "document-folder-row"} key={folder.name}>
        <button type="button" className={priority ? "normative-folder training-folder-priority" : "normative-folder"} disabled={disabled || !!visibility.pending} onClick={() => onOpen(folder.name)}>
          <svg className="normative-folder-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>
          {folder.description ? <div className="service-folder-info"><strong>{folder.name}</strong><small>{folder.description}</small>{priority && <span className="training-folder-priority-note">Рекомендовано к ознакомлению</span>}</div> : <span>{folder.name}</span>}
          <span className="normative-arrow" aria-hidden="true">›</span>
        </button>
        {admin && <button type="button" className="document-folder-hide" title="Скрыть папку, сохранив документы" aria-label={"Скрыть папку «" + folder.name + "»"} disabled={locked} onClick={() => void visibility.change(folder.name, true)}>
          <PortalIcon name="eye-off" size={19}/><span>{visibility.pending === folder.name ? "Скрываем…" : "Скрыть"}</span>
        </button>}
      </div>;
    })}
    {visible.length === 0 && <div className="normative-empty">Нет доступных папок.</div>}
    {admin && hidden.length > 0 && <details className="document-hidden-folders">
      <summary>Скрытые папки ({hidden.length})</summary>
      <p>Папки не отображаются в разделе. Все документы сохранены.</p>
      {hidden.map(folder => <div key={folder.name} className="document-hidden-row">
        <span><PortalIcon name="folder" size={21}/>{folder.name}</span>
        <button type="button" className="report-secondary-button" aria-label={"Восстановить папку «" + folder.name + "»"} disabled={locked} onClick={() => void visibility.change(folder.name, false)}>
          <PortalIcon name="restore" size={17}/> {visibility.pending === folder.name ? "Восстанавливаем…" : "Восстановить"}
        </button>
      </div>)}
    </details>}
  </div>;
}
