"use client";

import { KMB_ENABLED } from "@/lib/features";
import AdminRecordDelete from "@/components/AdminRecordDelete";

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

function StaffAttestation() {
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
    return (
      role === "instructor" &&
      enrollment.status === "Ожидает аттестации" &&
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

      if (data === "Аттестован") {
        setMessage(
          "Аттестация успешно пройдена. Курсант аттестован."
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
                    Только назначенный инструктор имеет право проводить аттестацию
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
                    <AdminRecordDelete role={role} category="exams" id={String(exam.id)} label={exam.title} onDeleted={loadData}/>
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


type PublicAttestationRow = {
  id: string;
  cadet_name: string;
  instructor_name: string | null;
  status: string;
  passed_subjects: number;
  total_subjects: number;
};

function PublicAttestation() {
  const [rows, setRows] = useState<PublicAttestationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  async function load() {
    setLoading(true);
    setError("");
    const { data, error } = await supabase.from("public_attestation_registry").select("*");
    if (error) setError(error.message);
    else setRows(data || []);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  return <div className="attestation">
    <div className="attestation-heading"><h1>Аттестация</h1><p>Публичный мониторинг подготовки и аттестации курсантов. Только просмотр.</p></div>
    <input className="attestation-input" placeholder="Поиск по ФИО..." value={search} onChange={e => setSearch(e.target.value)} />
    {error ? <div className="attestation-error">{error} <button onClick={() => void load()}>Повторить</button></div> : loading ? <p>Загрузка...</p> : <div className="attestation-list">
      {rows.filter(r => r.cadet_name.toLowerCase().includes(search.toLowerCase())).map(r => <div className="panel exam-card" key={r.id}>
        <div className="exam-card-header"><h3>{r.cadet_name}</h3><span>{r.status}</span></div>
        <div className="exam-instructor"><span>Назначенный инструктор</span><strong>{r.instructor_name || "Не назначен"}</strong></div>
        <p>Прогресс подготовки: {r.passed_subjects} / {r.total_subjects}</p>
        <progress value={r.passed_subjects} max={r.total_subjects || 1} style={{width:"100%"}} />
      </div>)}
      {!rows.filter(r => r.cadet_name.toLowerCase().includes(search.toLowerCase())).length && <div className="panel attestation-empty">Нет записей аттестации.</div>}
    </div>}
  </div>;
}

function EnabledAttestation({ role }: { role?: string }) {
  return role && ["admin", "officer", "instructor"].includes(role) ? <StaffAttestation /> : <PublicAttestation />;
}

export default function Attestation(props: Parameters<typeof EnabledAttestation>[0]) {
  return KMB_ENABLED ? <EnabledAttestation {...props} /> : null;
}
