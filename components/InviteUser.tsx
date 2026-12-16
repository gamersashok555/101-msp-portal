"use client";

import { useState } from "react";
import { supabase } from "../lib/supabase";
import "./invite-user.css";

type Personnel = {
  id: string;
  full_name: string;
};

export default function InviteUser({ onInvited }: { onInvited?: () => void }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("soldier");
  const [personnelId, setPersonnelId] = useState("");
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function showModal() {
    setOpen(true);
    setEmail("");
    setRole("soldier");
    setPersonnelId("");
    setSearch("");
    setError("");
    setSuccess("");
    setPersonnel([]);
    setLoading(true);

    try {
      const { data, error } = await supabase
        .from("personnel")
        .select("id, full_name")
        .is("profile_id", null)
        .eq("status", "На службе")
        .order("full_name");

      if (error) throw error;

      setPersonnel(data || []);
    } catch (e) {
      setError(
        (e as { message?: string }).message ||
          "Не удалось загрузить личный состав."
      );
    } finally {
      setLoading(false);
    }
  }

  function closeModal() {
    if (!sending) setOpen(false);
  }

  async function sendInvitation(e: React.FormEvent) {
    e.preventDefault();

    if (sending || !personnelId || !email.trim()) return;

    setSending(true);
    setError("");
    setSuccess("");

    try {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !data.session) {
        throw new Error("Необходима повторная авторизация.");
      }

      const response = await fetch("/api/admin/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          role,
          personnel_id: personnelId,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Не удалось отправить приглашение."
        );
      }

      setSuccess(
        `Приглашение для ${result.personnel_name} отправлено на ${email}.`
      );

      setPersonnel((previous) =>
        previous.filter((item) => item.id !== personnelId)
      );

      setEmail("");
      setPersonnelId("");
      setSearch("");
      setRole("soldier");
      onInvited?.();
    } catch (e) {
      setError(
        (e as { message?: string }).message ||
          "Произошла ошибка при отправке."
      );
    } finally {
      setSending(false);
    }
  }

  const filteredPersonnel = personnel.filter((item) =>
    item.full_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <button
        type="button"
        className="invite-primary"
        onClick={showModal}
      >
        + Пригласить пользователя
      </button>

      {open && (
        <div
          className="invite-overlay"
          onClick={closeModal}
        >
          <section
            className="invite-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="invite-header">
              <div>
                <span className="invite-eyebrow">
                  УПРАВЛЕНИЕ ДОСТУПОМ
                </span>

                <h2 id="invite-title">
                  Приглашение пользователя
                </h2>

                <p>
                  Предоставление доступа к информационному
                  порталу и привязка к личному составу.
                </p>
              </div>

              <button
                type="button"
                className="invite-close"
                onClick={closeModal}
                disabled={sending}
                aria-label="Закрыть"
              >
                ×
              </button>
            </header>

            <form
              className="invite-form"
              onSubmit={sendInvitation}
            >
              <label htmlFor="invite-email">
                Электронная почта
              </label>

              <input
                id="invite-email"
                type="email"
                placeholder="example@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                disabled={sending}
                required
              />

              <label htmlFor="invite-role">
                Роль пользователя
              </label>

              <select
                id="invite-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                disabled={sending}
              >
                <option value="soldier">
                  Военнослужащий
                </option>
                <option value="instructor">
                  Инструктор
                </option>
                <option value="officer">
                  Командование
                </option>
                <option value="admin">
                  Администратор
                </option>
              </select>

              {role === "admin" && (
                <div className="invite-warning">
                  Пользователь получит административные
                  полномочия на портале.
                </div>
              )}

              <label htmlFor="invite-search">
                Карточка военнослужащего
              </label>

              <input
                id="invite-search"
                type="search"
                placeholder="Поиск по ФИО..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                disabled={loading || sending}
              />

              <select
                aria-label="Выбор военнослужащего"
                value={personnelId}
                onChange={(e) =>
                  setPersonnelId(e.target.value)
                }
                disabled={loading || sending}
                required
              >
                <option value="">
                  {loading
                    ? "Загрузка..."
                    : "Выберите военнослужащего"}
                </option>

                {personnelId &&
                  !filteredPersonnel.some(
                    (item) => item.id === personnelId
                  ) && (
                    <option value={personnelId}>
                      {
                        personnel.find(
                          (item) => item.id === personnelId
                        )?.full_name
                      }
                    </option>
                  )}

                {filteredPersonnel.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.full_name}
                  </option>
                ))}
              </select>

              <p className="invite-help">
                Доступно для привязки: {personnel.length}.
                Отображаются только действующие
                военнослужащие без учётной записи.
              </p>

              <div className="invite-info">
                На указанную электронную почту будет
                отправлено приглашение. Роль и карточка
                военнослужащего назначаются автоматически
                при создании аккаунта.
              </div>

              {error && (
                <div className="invite-error" role="alert">
                  {error}
                </div>
              )}

              {success && (
                <div className="invite-success" role="status">
                  {success}
                </div>
              )}

              <footer className="invite-actions">
                <button
                  type="button"
                  className="invite-secondary"
                  onClick={closeModal}
                  disabled={sending}
                >
                  Закрыть
                </button>

                <button
                  type="submit"
                  className="invite-primary"
                  disabled={
                    loading ||
                    sending ||
                    !email.trim() ||
                    !personnelId
                  }
                >
                  {sending
                    ? "Отправка..."
                    : "Отправить приглашение"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  );
}