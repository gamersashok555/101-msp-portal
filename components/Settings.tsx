"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./settings.css";

type PortalSettings = {
  exam_passing_score: number;
  updated_at: string;
};

export default function Settings({ role }: { role: string }) {
  const [settings, setSettings] = useState<PortalSettings | null>(null);
  const [score, setScore] = useState("80");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      setNotice("");

      try {
        const { data, error } = await supabase.rpc("get_portal_settings");
        if (error) throw error;

        const value = data as Partial<PortalSettings> | null;
        if (
          !value ||
          typeof value.exam_passing_score !== "number" ||
          typeof value.updated_at !== "string"
        ) {
          throw new Error("Сервер вернул некорректные настройки портала.");
        }

        if (!cancelled) {
          setSettings({
            exam_passing_score: value.exam_passing_score,
            updated_at: value.updated_at,
          });
          setScore(String(value.exam_passing_score));
        }
      } catch (e) {
        if (!cancelled) {
          setError(
            (e as { message?: string })?.message ||
              "Не удалось загрузить настройки портала."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (role === "admin") void load();
    else setLoading(false);

    return () => {
      cancelled = true;
    };
  }, [role]);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (role !== "admin" || !settings || saving) return;

    const value = Number(score);
    if (!Number.isInteger(value) || value < 1 || value > 100) {
      setError("Укажи целое число от 1 до 100.");
      return;
    }

    if (value === settings.exam_passing_score) {
      setNotice("Проходной балл не изменился.");
      setError("");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const { data, error } = await supabase.rpc("update_portal_settings", {
        p_settings: { exam_passing_score: value },
        p_expected_updated_at: settings.updated_at,
      });

      if (error) throw error;

      const updated = data as Partial<PortalSettings> | null;
      if (
        !updated ||
        typeof updated.exam_passing_score !== "number" ||
        typeof updated.updated_at !== "string"
      ) {
        throw new Error("Настройки сохранены, но сервер вернул неожиданный ответ. Обнови страницу.");
      }

      setSettings({
        exam_passing_score: updated.exam_passing_score,
        updated_at: updated.updated_at,
      });
      setScore(String(updated.exam_passing_score));
      setNotice("Проходной балл успешно обновлён.");
    } catch (e) {
      setError(
        (e as { message?: string })?.message ||
          "Не удалось сохранить проходной балл."
      );
    } finally {
      setSaving(false);
    }
  }

  if (role !== "admin") {
    return <div className="accounts-empty">Недостаточно полномочий.</div>;
  }

  return (
    <section className="accounts-root settings-root">
      <header className="accounts-header">
        <div>
          <h2>Настройки портала</h2>
          <p>Параметры учебной части и аттестации</p>
        </div>
        <button type="button" onClick={() => window.location.reload()} disabled={loading || saving}>
          Обновить
        </button>
      </header>


      {loading ? (
        <div className="accounts-empty">Загрузка настроек...</div>
      ) : error && !settings ? (
        <div className="accounts-error" role="alert">{error}</div>
      ) : (
        <div className="settings-card">
          <div className="settings-card-heading">
            <div>
              <h3>Учебная часть</h3>
              <p>Проходной балл итоговой аттестации</p>
            </div>
          </div>

          <form className="settings-form" onSubmit={save}>
            <label htmlFor="exam-passing-score">Проходной балл</label>
            <div className="settings-score-control">
              <input
                id="exam-passing-score"
                type="number"
                min="1"
                max="100"
                step="1"
                required
                value={score}
                disabled={saving || !settings}
                onChange={(e) => {
                  setScore(e.target.value);
                  setNotice("");
                }}
                aria-describedby="exam-passing-score-help"
              />
              <span>из 100</span>
            </div>
            <p id="exam-passing-score-help" className="settings-help">
              Новое значение будет применяться к последующим аттестациям.
            </p>

            {error && <p className="accounts-error" role="alert">{error}</p>}
            {notice && <p className="accounts-active" role="status">{notice}</p>}

            <div className="settings-actions">
              <button
                type="submit"
                disabled={
                  saving ||
                  !settings ||
                  !/^\d+$/.test(score) ||
                  Number(score) < 1 ||
                  Number(score) > 100
                }
              >
                {saving ? "Сохранение..." : "Сохранить"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
