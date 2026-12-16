
"use client";

import { useState } from "react";
import { supabase } from "../lib/supabase";
import "./category-deletion.css";

const categories = [
  {
    id: "personnel",
    title: "Личный состав",
    description: "Полная очистка личного состава, кадровых и учебных записей.",
  },
  {
    id: "cadets",
    title: "Реестр курсантов",
    description: "Удаление курсантов и сведений об обучении.",
  },
  {
    id: "exams",
    title: "Аттестация",
    description: "Удаление записей об аттестации курсантов.",
  },
  {
    id: "graduations",
    title: "Выпуск курсантов",
    description: "Удаление записей о выпуске курсантов.",
  },
];

const tableNames: Record<string, string> = {
  personnel: "Личный состав",
  awards: "Награды", penalties: "Взыскания", training: "Учебные записи",
  order_training_enrollments: "Связи приказов с зачислениями",
  orders: "Приказы", order_drafts: "Черновики приказов", order_personnel: "Кадровая история",
  reports: "Рапорты", report_recipients: "Получатели рапортов", training_lessons: "Учебные занятия",
  training_enrollments: "Реестр курсантов",
  training_progress: "Успеваемость",
  training_lesson_participants: "Участники занятий",
  exams: "Аттестация",
  order_graduations: "Выпуск курсантов",
};

type Preview = {
  success: boolean;
  category: string;
  total_count: number;
  tables: Record<string, number>;
  deletion_mode: string;
  preserved_tables?: Record<string, number>;
};

type DeletionResult = {
  success: boolean;
  category: string;
  deleted_count: number;
  tables: Record<string, number>;
  deleted_by: string;
  deleted_at: string;
  reason: string;
};

export default function CategoryDeletion({
  role,
}: {
  role: string;
}) {
  const [category, setCategory] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<DeletionResult | null>(null);

  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [accepted, setAccepted] = useState(false);

  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [error, setError] = useState("");

  const busy = loading || deleting || exporting;

  const selectedCategory = categories.find(
    (item) => item.id === category
  );

  const canDelete =
    role === "admin" &&
    !busy &&
    preview !== null &&
    preview.category === category &&
    preview.total_count > 0 &&
    reason.trim().length > 0 &&
    reason.trim().length <= 2000 &&
    confirmation === "УДАЛИТЬ" &&
    accepted &&
    (category !== "personnel" || exportMessage.length > 0);

  function resetConfirmation() {
    setReason("");
    setConfirmation("");
    setAccepted(false);
  }

  function selectCategory(value: string) {
    if (busy) return;

    setCategory(value);
    setPreview(null);
    setResult(null);
    setError("");
    setExportMessage("");
    resetConfirmation();
  }

  async function loadPreview() {
    if (!category || busy || role !== "admin") return;

    setLoading(true);
    setError("");
    setExportMessage("");
    setPreview(null);
    setResult(null);
    resetConfirmation();

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "admin_preview_category_deletion",
        {
          p_category: category,
        }
      );

      if (rpcError) throw new Error(rpcError.message);

      if (
        !data?.success ||
        data.category !== category ||
        !Number.isSafeInteger(data.total_count) ||
        data.total_count < 0 ||
        !data.tables ||
        typeof data.tables !== "object"
      ) {
        throw new Error("Некорректный ответ сервера.");
      }

      setPreview(data as Preview);
    } catch (e) {
      setError(
        (e as Error).message ||
          "Не удалось получить сведения о категории."
      );
    } finally {
      setLoading(false);
    }
  }

  async function exportCategory() {
    if (!category || busy || role !== "admin" || !preview) return;
    setExporting(true);
    setError("");
    setExportMessage("");
    try {
      const { data, error: rpcError } = await supabase.rpc(
        "admin_export_category_data", { p_category: category }
      );
      if (rpcError) throw new Error(rpcError.message);
      if (!data?.success || data.category !== category || !data.data ||
          !Number.isSafeInteger(data.total_count) || data.total_count < 0) {
        throw new Error("Некорректный ответ сервера.");
      }
      if (category === "personnel" && (data.format_version !== "2.0" || !data.preserved_links || data.total_count !== preview.total_count)) {
        throw new Error("Копия не соответствует предпросмотру или формату 2.0. Обновите сведения.");
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `backup_${category}_${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      document.body.appendChild(link);
      try { link.click(); } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setExportMessage(`Файл сформирован. Записей в копии: ${data.total_count}. Проверьте загрузки браузера.`);
    } catch (e) {
      setError((e as Error).message || "Не удалось экспортировать данные.");
    } finally {
      setExporting(false);
    }
  }

  async function deleteCategory() {
    if (!canDelete || !preview) return;

    setDeleting(true);
    setError("");
    setResult(null);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "admin_delete_category_data",
        {
          p_category: category,
          p_reason: reason.trim(),
          p_confirmation: confirmation,
          p_expected_count: preview.total_count,
        }
      );

      if (rpcError) throw new Error(rpcError.message);

      if (
        !data?.success ||
        data.category !== category ||
        !Number.isSafeInteger(data.deleted_count)
      ) {
        throw new Error(
          "Не удалось подтвердить результат операции."
        );
      }

      setResult(data as DeletionResult);
      setPreview(null);
      resetConfirmation();
    } catch (e) {
      setError(
        (e as Error).message ||
          "Не удалось подтвердить удаление."
      );

      setPreview(null);
      resetConfirmation();
    } finally {
      setDeleting(false);
    }
  }

  if (role !== "admin") {
    return (
      <p role="alert">
        Недостаточно полномочий.
      </p>
    );
  }

  return (
    <section className="cd-root">
      <header className="cd-header">
        <div>
          <h2>Массовое удаление данных</h2>
          <p>
            Административное управление содержимым
            информационной системы.
          </p>
        </div>

        <span className="cd-badge">
          Критическая операция
        </span>
      </header>

      <div className="cd-warning">
        <strong>Внимание! Безвозвратное удаление.</strong>

        <p>
          Данные выбранной категории будут физически
          удалены из базы данных. Восстановление через
          корзину невозможно.
        </p>

        <p>
          При наличии защищённых связанных записей
          сервер может отклонить операцию.
        </p>
      </div>

      <div className="cd-section">
        <h3>1. Выбор категории</h3>

        <div className="cd-categories">
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={busy}
              aria-pressed={category === item.id}
              className={
                "cd-category" +
                (category === item.id ? " cd-selected" : "")
              }
              onClick={() => selectCategory(item.id)}
            >
              <strong>{item.title}</strong>
              <span>{item.description}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          className="cd-button"
          disabled={!category || busy}
          onClick={loadPreview}
        >
          {loading
            ? "Получение данных..."
            : "Получить сведения о категории"}
        </button>
      </div>

      {error && (
        <div className="cd-error" role="alert">
          <strong>Операция не подтверждена</strong>
          <p>{error}</p>
          <p>
            Перед повторной попыткой обновите сведения
            о категории.
          </p>
        </div>
      )}

      {preview && (
        <>
          <div className="cd-section">
            <h3>2. Предпросмотр удаления</h3>

            <div className="cd-export">
              <div className="cd-export-info">
                <strong>Резервное копирование</strong>
                <p>Сохраните копию данных выбранной категории перед безвозвратным удалением.</p>
              </div>
              <button type="button" className="cd-button cd-export-button"
                disabled={busy || preview.total_count === 0} onClick={exportCategory}>
                {exporting ? "Формирование файла..." : "↓ Скачать резервную копию"}
              </button>
              {exportMessage && <div className="cd-export-success" role="status">{exportMessage}</div>}
            </div>

            <div className="cd-summary">
              <span>Выбранная категория</span>
              <strong>{selectedCategory?.title}</strong>

              <span>Записей в выбранных таблицах</span>
              <strong className="cd-count">
                {preview.total_count.toLocaleString("ru-RU")}
              </strong>

              <span>Режим удаления</span>
              <strong>{category === "personnel" ? "Полная очистка с зависимостями" : "Полное удаление"}</strong>
            </div>

            <div className="cd-table-wrapper">
              <table className="cd-table">
                <thead>
                  <tr>
                    <th>Тип данных</th>
                    <th>Количество записей</th>
                  </tr>
                </thead>

                <tbody>
                  {Object.entries(preview.tables).map(
                    ([table, count]) => (
                      <tr key={table}>
                        <td>{tableNames[table] || table}</td>
                        <td>
                          {count.toLocaleString("ru-RU")}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>

            {category === "personnel" && <div className="cd-warning">
              <strong>Полная очистка личного состава</strong>
              <p>Перед удалением скачайте резервную копию формата 2.0 и убедитесь, что файл сохранён. Без неё восстановление невозможно.</p>
              <p>Приказы, рапорты и занятия сохраняются, но их связи с сотрудниками будут обнулены.</p>
              <div className="cd-table-wrapper"><table className="cd-table"><thead><tr><th>Сохраняемые документы</th><th>Отвязываемые записи</th></tr></thead><tbody>{Object.entries(preview.preserved_tables || {}).map(([table, count]) => <tr key={table}><td>{tableNames[table] || table}</td><td>{count}</td></tr>)}</tbody></table></div>
            </div>}
            <small>
              Предпросмотр показывает записи выбранных
              таблиц. Связанные ограничения проверяются
              сервером при удалении.
            </small>
          </div>

          {preview.total_count === 0 ? (
            <div className="cd-empty">
              В выбранной категории отсутствуют записи.
            </div>
          ) : (
            <div className="cd-section">
              <h3>3. Подтверждение операции</h3>

              <div className="cd-field">
                <label htmlFor="cd-reason">
                  Причина удаления *
                </label>

                <textarea
                  id="cd-reason"
                  value={reason}
                  disabled={busy}
                  maxLength={2000}
                  rows={4}
                  placeholder="Укажите основание для удаления данных..."
                  onChange={(e) => setReason(e.target.value)}
                />

                <small>{reason.length} / 2000</small>
              </div>

              <div className="cd-field">
                <label htmlFor="cd-confirmation">
                  Для подтверждения введите слово УДАЛИТЬ
                </label>

                <input
                  id="cd-confirmation"
                  type="text"
                  value={confirmation}
                  disabled={busy}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="УДАЛИТЬ"
                  onChange={(e) =>
                    setConfirmation(e.target.value)
                  }
                />
              </div>

              <label className="cd-checkbox">
                <input
                  type="checkbox"
                  checked={accepted}
                  disabled={busy}
                  onChange={(e) =>
                    setAccepted(e.target.checked)
                  }
                />

                <span>
                  Я подтверждаю, что сохранил резервную копию, и подтверждаю удаление данных выбранной
                  категории и осознаю невозможность их
                  восстановления через корзину. Для восстановления необходима резервная копия.
                </span>
              </label>

              <div className="cd-actions">
                <button
                  type="button"
                  className="cd-button"
                  disabled={busy}
                  onClick={() => {
                    setPreview(null);
                    resetConfirmation();
                  }}
                >
                  Отмена
                </button>

                <button
                  type="button"
                  className="cd-danger-button"
                  disabled={!canDelete}
                  onClick={deleteCategory}
                >
                  {deleting
                    ? "Выполняется удаление..."
                    : `Удалить безвозвратно (${preview.total_count})`}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {result && (
        <div className="cd-success" role="status">
          <h3>Удаление успешно завершено</h3>

          <div className="cd-summary">
            <span>Категория</span>
            <strong>
              {
                categories.find(
                  (item) => item.id === result.category
                )?.title
              }
            </strong>

            <span>Удалено записей</span>
            <strong>{result.deleted_count}</strong>

            <span>Дата операции</span>
            <strong>
              {new Date(result.deleted_at).toLocaleString(
                "ru-RU"
              )}
            </strong>

            <span>Причина</span>
            <strong>{result.reason}</strong>
          </div>

          <p>
            Сведения об операции внесены в журнал
            технического аудита.
          </p>

          <button
            type="button"
            className="cd-button"
            onClick={() => selectCategory("")}
          >
            Завершить
          </button>
        </div>
      )}
    </section>
  );
}
