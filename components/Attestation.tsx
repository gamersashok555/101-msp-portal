"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Person = {
  id: string;
  full_name: string;
};

type Enrollment = {
  id: string;
  personnel_id: string;
  instructor_id: string | null;
  status: string;
  enrolled_at: string;
};

type Exam = {
  id: string;
  personnel_id: string;
  instructor_id: string | null;
  title: string;
  score: number;
  passed: boolean;
  created_at: string;
};

export default function Attestation() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [personnel, setPersonnel] = useState<Person[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [role, setRole] = useState("");
  const [personnelId, setPersonnelId] = useState("");
  const [passingScore, setPassingScore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [
        enrollmentResult,
        personnelResult,
        examResult,
        roleResult,
        personnelIdResult,
        passingScoreResult,
      ] = await Promise.all([
        supabase
          .from("training_enrollments")
          .select("*")
          .order("enrolled_at", { ascending: false }),

        supabase
          .from("personnel")
          .select("id, full_name"),

        supabase
          .from("exams")
          .select("*")
          .eq("title", "Итоговая аттестация")
          .order("created_at", { ascending: false }),

        supabase.rpc("training_user_role"),

        supabase.rpc("training_personnel_id"),

        supabase.rpc("get_exam_passing_score"),
      ]);

      const requestError =
        enrollmentResult.error ||
        personnelResult.error ||
        examResult.error ||
        roleResult.error ||
        personnelIdResult.error ||
        passingScoreResult.error;

      if (requestError) {
        throw requestError;
      }

      const currentPassingScore = Number(passingScoreResult.data);
      if (
        !Number.isInteger(currentPassingScore) ||
        currentPassingScore < 1 ||
        currentPassingScore > 100
      ) {
        throw new Error("Не удалось получить корректный проходной балл.");
      }

      setEnrollments(enrollmentResult.data || []);
      setPersonnel(personnelResult.data || []);
      setExams(examResult.data || []);
      setRole(roleResult.data || "");
      setPersonnelId(personnelIdResult.data || "");
      setPassingScore(currentPassingScore);
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
        "Не удалось загрузить данные аттестации."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  function getName(id: string | null) {
    if (!id) return "Не назначен";

    return (
      personnel.find((person) => person.id === id)?.full_name ||
      "Неизвестно"
    );
  }

  function canExamine(enrollment: Enrollment) {
    if (role === "admin" || role === "officer") {
      return true;
    }

    return (
      role === "instructor" &&
      personnelId !== "" &&
      enrollment.instructor_id === personnelId
    );
  }

  async function submitExam(enrollment: Enrollment) {
    setError("");
    setMessage("");

    const rawScore = scores[enrollment.id] || "";
    const score = Number(rawScore);

    if (
      rawScore.trim() === "" ||
      !Number.isInteger(score) ||
      score < 0 ||
      score > 100
    ) {
      setError("Введите целое число от 0 до 100.");
      return;
    }

    if (!canExamine(enrollment)) {
      setError("Недостаточно полномочий.");
      return;
    }

    const confirmed = window.confirm(
      `Завершить аттестацию курсанта ${getName(
        enrollment.personnel_id
      )} с результатом ${score} баллов?`
    );

    if (!confirmed) return;

    setSaving(enrollment.id);

    try {
      const { data, error } = await supabase.rpc(
        "submit_training_exam",
        {
          p_enrollment_id: enrollment.id,
          p_score: score,
        }
      );

      if (error) throw error;

      setScores((previous) => {
        const updated = { ...previous };
        delete updated[enrollment.id];
        return updated;
      });

      await loadData();

      if (data === "Ожидает приказа") {
        setMessage(
          "Аттестация успешно пройдена. Рапорт о завершении КМБ автоматически сформирован и направлен командованию. Курсант ожидает приказа о выпуске."
        );
      } else {
        setMessage(
          `Аттестация завершена. Новый статус: ${data}.`
        );
      }
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
        "Не удалось сохранить результат."
      );
    } finally {
      setSaving(null);
    }
  }

  const awaiting = enrollments.filter(
    (item) => item.status === "Ожидает аттестации"
  );

  const filtered = awaiting.filter((item) =>
    getName(item.personnel_id)
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="attestation">
      <div className="attestation-heading">
        <div className="eyebrow">
          УЧЕБНАЯ РОТА · ЭКЗАМЕНАЦИОННАЯ ДЕЯТЕЛЬНОСТЬ
        </div>

        <h1>Аттестация</h1>

        <p>
          Проведение итоговых экзаменов и учёт
          результатов подготовки курсантов.
        </p>
      </div>

      {error && (
        <div className="attestation-error">
          {error}
        </div>
      )}

      {message && (
        <div className="attestation-success" role="status">
          {message}
        </div>
      )}

      <h2 className="section-title">
        Курсанты, допущенные к аттестации
      </h2>

      <input
        className="attestation-input"
        placeholder="Поиск курсанта по ФИО..."
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      {loading ? (
        <div className="panel">
          Загрузка данных...
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel attestation-empty">
          Курсанты, ожидающие аттестации, отсутствуют.
        </div>
      ) : (
        <div className="attestation-list">
          {filtered.map((item) => {
            const rawScore = scores[item.id] || "";
            const score = Number(rawScore);

            const valid =
              rawScore.trim() !== "" &&
              Number.isInteger(score) &&
              score >= 0 &&
              score <= 100;

            return (
              <div className="panel exam-card" key={item.id}>
                <div className="exam-card-header">
                  <div>
                    <h3>{getName(item.personnel_id)}</h3>
                    <p>Учебная рота</p>
                  </div>

                  <span className="exam-badge exam-passed">
                    Допущен
                  </span>
                </div>

                <div className="exam-instructor">
                  <span>Назначенный инструктор</span>
                  <strong>
                    {getName(item.instructor_id)}
                  </strong>
                </div>

                {canExamine(item) ? (
                  <>
                    <label className="exam-label">
                      Результат итоговой аттестации
                    </label>

                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      className="attestation-input"
                      placeholder="Введите количество баллов"
                      value={rawScore}
                      disabled={saving !== null}
                      onChange={(event) =>
                        setScores((previous) => ({
                          ...previous,
                          [item.id]: event.target.value,
                        }))
                      }
                    />

                    <div className="exam-result">
                      <span>
                        Проходной балл:{" "}
                        {passingScore === null ? "—" : `${passingScore} из 100`}
                      </span>

                      {valid && passingScore !== null && (
                        <strong
                          className={
                            score >= passingScore
                              ? "result-passed"
                              : "result-failed"
                          }
                        >
                          {score >= passingScore
                            ? "Аттестация пройдена"
                            : "Аттестация не пройдена"}
                        </strong>
                      )}
                    </div>

                    <button
                      className="primary-button"
                      disabled={!valid || saving !== null || passingScore === null}
                      onClick={() => submitExam(item)}
                    >
                      {saving === item.id
                        ? "Сохранение..."
                        : "Завершить аттестацию"}
                    </button>
                  </>
                ) : (
                  <div className="attestation-empty">
                    У вас нет полномочий для аттестации
                    данного курсанта.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <h2 className="section-title">
        История аттестаций
      </h2>

      <div className="exam-table-wrapper">
        <table className="exam-table">
          <thead>
            <tr>
              <th>ФИО курсанта</th>
              <th>Аттестация</th>
              <th>Баллы</th>
              <th>Результат</th>
              <th>Дата проведения</th>
            </tr>
          </thead>

          <tbody>
            {exams.length === 0 ? (
              <tr>
                <td colSpan={5} className="attestation-empty">
                  Проведённые аттестации отсутствуют.
                </td>
              </tr>
            ) : (
              exams.map((exam) => (
                <tr key={exam.id}>
                  <td>{getName(exam.personnel_id)}</td>
                  <td>{exam.title}</td>
                  <td>
                    <strong>{exam.score} / 100</strong>
                  </td>
                  <td>
                    <span
                      className={`exam-badge ${
                        exam.passed
                          ? "exam-passed"
                          : "exam-failed"
                      }`}
                    >
                      {exam.passed ? "Сдано" : "Не сдано"}
                    </span>
                  </td>
                  <td>
                    {new Date(
                      exam.created_at
                    ).toLocaleDateString("ru-RU")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
