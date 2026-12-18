"use client";

import { KMB_ENABLED } from "@/lib/features";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Person = {
  id: string;
  full_name: string;
};

type Enrollment = {
  id: string;
  personnel_id: string;
  status: string;
  completed_at: string | null;
};

type Exam = {
  id: string;
  enrollment_id: string | null;
  score: number;
  passed: boolean;
  created_at: string;
};

type Order = {
  id: string;
  order_number: string;
  order_type: string;
  order_date: string;
  discord_url: string;
  issued_by: string;
  registered_by: string;
  notes: string | null;
  created_at: string;
};

type OrderGraduation = {
  id: string;
  order_id: string;
  enrollment_id: string;
};

function EnabledGraduation() {
  const [personnel, setPersonnel] = useState<Person[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [graduations, setGraduations] = useState<OrderGraduation[]>([]);

  const [selected, setSelected] = useState<string[]>([]);

  const [orderNumber, setOrderNumber] = useState("");
  const [orderDate, setOrderDate] = useState("");
  const [discordUrl, setDiscordUrl] = useState("");
  const [issuedBy, setIssuedBy] = useState("");
  const [notes, setNotes] = useState("");

  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [
        personnelResult,
        enrollmentResult,
        examResult,
        orderResult,
        graduationResult,
        roleResult,
      ] = await Promise.all([
        supabase
          .from("personnel")
          .select("id, full_name"),

        supabase
          .from("training_enrollments")
          .select("*"),

        supabase
          .from("exams")
          .select("*")
          .eq("title", "Итоговая аттестация")
          .eq("passed", true)
          .order("created_at", { ascending: false }),

        supabase
          .from("orders")
          .select("*")
          .eq("order_type", "Об окончании обучения")
          .order("order_date", { ascending: false }),

        supabase
          .from("order_graduations")
          .select("*"),

        supabase.rpc("training_user_role"),
      ]);

      const requestError =
        personnelResult.error ||
        enrollmentResult.error ||
        examResult.error ||
        orderResult.error ||
        graduationResult.error ||
        roleResult.error;

      if (requestError) throw requestError;

      setPersonnel(personnelResult.data || []);
      setEnrollments(enrollmentResult.data || []);
      setExams(examResult.data || []);
      setOrders(orderResult.data || []);
      setGraduations(graduationResult.data || []);
      setRole(roleResult.data || "");

      setSelected((previous) =>
        previous.filter((id) =>
          (enrollmentResult.data || []).some(
            (item) =>
              item.id === id &&
              item.status === "Аттестован"
          )
        )
      );
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
        "Не удалось загрузить данные."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const today = new Date();

    const localDate = new Date(
      today.getTime() -
      today.getTimezoneOffset() * 60000
    )
      .toISOString()
      .slice(0, 10);

    setOrderDate(localDate);

    loadData();
  }, []);

  const canRegister =
    role === "admin" || role === "officer";

  function getName(personnelId: string) {
    return (
      personnel.find(
        (person) => person.id === personnelId
      )?.full_name || "Неизвестно"
    );
  }

  function getEnrollmentName(enrollmentId: string) {
    const enrollment = enrollments.find(
      (item) => item.id === enrollmentId
    );

    return enrollment
      ? getName(enrollment.personnel_id)
      : "Неизвестно";
  }

  function getExam(enrollmentId: string) {
    return exams.find(
      (exam) => exam.enrollment_id === enrollmentId
    );
  }

  function formatDate(date: string) {
    return new Date(
      date + "T00:00:00"
    ).toLocaleDateString("ru-RU");
  }

  const awaiting = enrollments.filter(
    (item) => item.status === "Аттестован"
  );

  const filtered = awaiting.filter((item) =>
    getName(item.personnel_id)
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function toggleSelection(id: string) {
    if (!canRegister || saving) return;

    setSelected((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );
  }

  function selectAll() {
    if (!canRegister || saving) return;

    const visibleIds = filtered.map((item) => item.id);

    setSelected((previous) =>
      Array.from(new Set([...previous, ...visibleIds]))
    );
  }

  function clearSelection() {
    setSelected([]);
  }

  async function registerOrder() {
    setError("");
    setMessage("");

    if (!canRegister) {
      setError("Недостаточно полномочий.");
      return;
    }

    if (selected.length === 0) {
      setError("Выберите хотя бы одного курсанта.");
      return;
    }

    if (!orderNumber.trim()) {
      setError("Укажите номер приказа.");
      return;
    }

    if (!orderDate) {
      setError("Укажите дату издания приказа.");
      return;
    }

    if (!issuedBy.trim()) {
      setError("Укажите, кем издан приказ.");
      return;
    }

    const discordPattern =
      /^https:\/\/discord\.com\/channels\/\d+\/\d+\/\d+$/;

    if (!discordPattern.test(discordUrl.trim())) {
      setError("Укажите корректную ссылку на сообщение Discord.");
      return;
    }

    const confirmed = window.confirm(
      `Зарегистрировать приказ № ${orderNumber}?\n\n` +
      `Количество курсантов: ${selected.length}\n\n` +
      "После регистрации обучение будет официально завершено."
    );

    if (!confirmed) return;

    setSaving(true);

    try {
      const { error } = await supabase.rpc(
        "register_graduation_order",
        {
          p_order_number: orderNumber.trim(),
          p_order_date: orderDate,
          p_discord_url: discordUrl.trim(),
          p_issued_by: issuedBy.trim(),
          p_enrollment_ids: selected,
          p_notes: notes.trim() || null,
        }
      );

      if (error) throw error;

      const count = selected.length;

      setSelected([]);
      setOrderNumber("");
      setDiscordUrl("");
      setIssuedBy("");
      setNotes("");

      await loadData();

      setMessage(
        `Приказ успешно зарегистрирован. ` +
        `Выпущено курсантов: ${count}.`
      );
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
        "Не удалось зарегистрировать приказ."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="graduation">

      <div className="graduation-heading">
        <div className="eyebrow">
          УЧЕБНАЯ РОТА · ЗАВЕРШЕНИЕ ПОДГОТОВКИ
        </div>

        <h1>Выпуск курсантов</h1>

        <p>
          Регистрация приказов командования
          об окончании обучения.
        </p>
      </div>

      {error && (
        <div className="attestation-error">
          {error}
        </div>
      )}

      {message && (
        <div className="attestation-success">
          {message}
        </div>
      )}

      <h2 className="section-title">
        Аттестованные курсанты
      </h2>

      <div className="graduation-toolbar">
        <input
          className="attestation-input"
          placeholder="Поиск курсанта по ФИО..."
          value={search}
          onChange={(event) =>
            setSearch(event.target.value)
          }
        />

        {canRegister && (
          <div className="graduation-actions">
            <button
              className="graduation-secondary-button"
              onClick={selectAll}
              disabled={saving || loading}
            >
              Выбрать всех
            </button>

            <button
              className="graduation-secondary-button"
              onClick={clearSelection}
              disabled={saving}
            >
              Снять выбор
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="panel">
          Загрузка данных...
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel graduation-empty">
          Аттестованные курсанты отсутствуют.
        </div>
      ) : (
        <div className="graduation-list">
          {filtered.map((item) => {
            const exam = getExam(item.id);
            const isSelected = selected.includes(item.id);

            return (
              <div
                key={item.id}
                className={`panel graduation-card ${
                  isSelected ? "graduation-selected" : ""
                }`}
              >
                <div className="graduation-person">
                  {canRegister && (
                    <input
                      type="checkbox"
                      className="graduation-checkbox"
                      checked={isSelected}
                      disabled={saving}
                      onChange={() =>
                        toggleSelection(item.id)
                      }
                      aria-label={`Выбрать ${getName(
                        item.personnel_id
                      )}`}
                    />
                  )}

                  <div>
                    <h3>
                      {getName(item.personnel_id)}
                    </h3>

                    <p>Учебная рота</p>

                    <span className="result-passed">
                      {exam
                        ? `Аттестация: ${exam.score}/100`
                        : "Результат не найден"}
                    </span>
                  </div>
                </div>

                <span className="graduation-status">
                  Аттестован
                </span>
              </div>
            );
          })}
        </div>
      )}

      {!loading && canRegister && awaiting.length > 0 && (
        <div className="panel graduation-form">

          <h2>Реквизиты приказа</h2>

          <p className="graduation-description">
            Укажите сведения об уже опубликованном
            в Discord приказе.
          </p>

          <fieldset disabled={saving}>

            <div className="graduation-form-grid">

              <div className="graduation-field">
                <label>Номер приказа *</label>

                <input
                  className="attestation-input"
                  placeholder="Например, 014"
                  value={orderNumber}
                  onChange={(event) =>
                    setOrderNumber(event.target.value)
                  }
                />
              </div>

              <div className="graduation-field">
                <label>Дата издания *</label>

                <input
                  type="date"
                  className="attestation-input"
                  value={orderDate}
                  onChange={(event) =>
                    setOrderDate(event.target.value)
                  }
                />
              </div>

            </div>

            <div className="graduation-field">
              <label>Кем издан приказ *</label>

              <input
                className="attestation-input"
                placeholder="Должность, звание, ФИО"
                value={issuedBy}
                onChange={(event) =>
                  setIssuedBy(event.target.value)
                }
              />
            </div>

            <div className="graduation-field">
              <label>Ссылка на приказ в Discord *</label>

              <input
                type="url"
                className="attestation-input"
                placeholder="https://discord.com/channels/..."
                value={discordUrl}
                onChange={(event) =>
                  setDiscordUrl(event.target.value)
                }
              />
            </div>

            <div className="graduation-field">
              <label>Дополнительные примечания</label>

              <textarea
                className="attestation-input"
                rows={4}
                placeholder="Дополнительная информация..."
                value={notes}
                onChange={(event) =>
                  setNotes(event.target.value)
                }
              />
            </div>

          </fieldset>

          <div className="graduation-notice">
            После регистрации приказа выбранные
            курсанты получат статус «Выпущен».
            Действие будет зафиксировано
            в журнале аудита.
          </div>

          <button
            className="primary-button graduation-submit"
            disabled={
              saving ||
              loading ||
              selected.length === 0
            }
            onClick={registerOrder}
          >
            {saving
              ? "Регистрация приказа..."
              : `Зарегистрировать приказ (${selected.length})`}
          </button>

        </div>
      )}

      {!loading && !canRegister && (
        <div className="panel graduation-notice">
          Регистрация приказов доступна только
          администраторам и офицерам.
        </div>
      )}

      <h2 className="section-title">
        История зарегистрированных приказов
      </h2>

      {loading ? (
        <div className="panel">
          Загрузка истории...
        </div>
      ) : orders.length === 0 ? (
        <div className="panel graduation-empty">
          Зарегистрированные приказы отсутствуют.
        </div>
      ) : (
        <div className="graduation-history">
          {orders.map((order) => {
            const members = graduations.filter(
              (item) => item.order_id === order.id
            );

            return (
              <div
                className="panel graduation-order"
                key={order.id}
              >
                <div className="graduation-order-header">
                  <div>
                    <span className="graduation-order-number">
                      ПРИКАЗ № {order.order_number}
                    </span>

                    <h3>{order.order_type}</h3>
                  </div>

                  <span className="exam-badge exam-passed">
                    Зарегистрирован
                  </span>
                </div>

                <div className="graduation-order-details">

                  <div>
                    <span>Дата издания</span>
                    <strong>
                      {formatDate(order.order_date)}
                    </strong>
                  </div>

                  <div>
                    <span>Кем издан</span>
                    <strong>{order.issued_by}</strong>
                  </div>

                  <div>
                    <span>Дата регистрации</span>
                    <strong>
                      {new Date(
                        order.created_at
                      ).toLocaleString("ru-RU")}
                    </strong>
                  </div>

                  <div>
                    <span>Выпущено курсантов</span>
                    <strong>{members.length}</strong>
                  </div>

                </div>

                <div className="graduation-order-members">
                  <h4>Выпущенные курсанты</h4>

                  {members.map((member) => (
                    <div
                      className="graduation-order-member"
                      key={member.id}
                    >
                      {getEnrollmentName(
                        member.enrollment_id
                      )}
                    </div>
                  ))}
                </div>

                {order.notes && (
                  <div className="graduation-order-notes">
                    <h4>Примечания</h4>
                    <p>{order.notes}</p>
                  </div>
                )}

                <a
                  className="graduation-discord-link"
                  href={order.discord_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Открыть оригинал приказа в Discord ↗
                </a>

              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
export default function Graduation() {
  return KMB_ENABLED ? <EnabledGraduation /> : null;
}
