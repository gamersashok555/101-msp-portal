"use client";

import { useEffect, useState } from "react";
import TrainingMaterials from "./TrainingMaterials";
import CadetLessonHistory from "./CadetLessonHistory";
import { supabase } from "@/lib/supabase";

type Enrollment = {
  id: string;
  personnel_id: string;
  instructor_id: string | null;
  status: string;
  enrolled_at: string;
};

type Subject = {
  id: number;
  name: string;
  description: string;
};

type Progress = {
  subject_id: number;
  status: string;
  notes: string | null;
};

type Props = {
  enrollment: Enrollment;
  cadetName: string;
  instructorName: string;
  role: string;
  onBack: () => void;
};

export default function CadetCard({
  enrollment,
  cadetName,
  instructorName,
  role,
  onBack,
}: Props) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [personnelId, setPersonnelId] = useState<string | null>(null);
  const [status, setStatus] = useState(enrollment.status);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const isManager = ["admin", "officer"].includes(role);

  const isActive = [
    "На обучении",
    "Повторная подготовка",
  ].includes(status);

  const canEdit =
    isActive &&
    (isManager ||
      (role === "instructor" &&
        personnelId !== null &&
        personnelId === enrollment.instructor_id));

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.all([
        supabase
          .from("training_subjects")
          .select("id, name, description")
          .eq("is_active", true)
          .order("sort_order"),

        supabase
          .from("training_progress")
          .select("subject_id, status, notes")
          .eq("enrollment_id", enrollment.id),

        supabase.rpc("training_personnel_id"),
      ]);

      const failed = results.find((result) => result.error);

      if (failed?.error) throw failed.error;

      setSubjects(results[0].data || []);
      setProgress(results[1].data || []);
      setPersonnelId(results[2].data || null);
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
          "Не удалось загрузить карточку."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [enrollment.id]);

  function getResult(subjectId: number) {
    return (
      progress.find((item) => item.subject_id === subjectId) || {
        subject_id: subjectId,
        status: "Не пройдено",
        notes: "",
      }
    );
  }

  const completed = subjects.filter(
    (subject) => getResult(subject.id).status === "Пройдено"
  ).length;

  const percent = subjects.length
    ? Math.round((completed / subjects.length) * 100)
    : 0;

  async function saveSubject(
    subjectId: number,
    newStatus: string,
    notes: string
  ) {
    if (!canEdit || saving) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const { error } = await supabase
        .from("training_progress")
        .upsert(
          {
            enrollment_id: enrollment.id,
            subject_id: subjectId,
            instructor_id: personnelId,
            status: newStatus,
            notes: notes || null,
            completed_at:
              newStatus === "Пройдено"
                ? new Date().toISOString()
                : null,
          },
          {
            onConflict: "enrollment_id,subject_id",
          }
        )
        .select("id")
        .single();

      if (error) throw error;

      setProgress((previous) => [
        ...previous.filter(
          (item) => item.subject_id !== subjectId
        ),
        {
          subject_id: subjectId,
          status: newStatus,
          notes,
        },
      ]);

      setMessage("Результат успешно сохранён.");
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
          "Не удалось сохранить результат."
      );
    } finally {
      setSaving(false);
    }
  }

  async function admitToExam() {
    if (
      !canEdit ||
      loading ||
      !subjects.length ||
      completed !== subjects.length ||
      saving
    ) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const { error } = await supabase
        .rpc("admit_cadet_to_exam", {
          p_enrollment_id: enrollment.id,
        });

      if (error) throw error;

      setStatus("Ожидает аттестации");
      setMessage("Курсант допущен к аттестации.");
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
          "Не удалось допустить курсанта."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="cadet-card">
      <button
        className="logout-button"
        onClick={onBack}
        disabled={saving}
      >
        ← Вернуться в реестр курсантов
      </button>

      <div className="panel cadet-card-header">
        <div className="eyebrow">
          КАРТОЧКА УЧЕБНОЙ ПОДГОТОВКИ
        </div>

        <h1>{cadetName}</h1>

        <span className="cadets-status">{status}</span>

        <div className="cadet-card-info">
          <div>
            <span>Ответственный инструктор</span>
            <strong>{instructorName}</strong>
          </div>

          <div>
            <span>Дата зачисления</span>
            <strong>
              {new Date(
                enrollment.enrolled_at + "T00:00:00"
              ).toLocaleDateString("ru-RU")}
            </strong>
          </div>
        </div>

        <div className="cadet-progress-header">
          <span>Общий прогресс подготовки</span>
          <strong>{percent}%</strong>
        </div>

        <div className="cadet-card-progress">
          <div style={{ width: `${percent}%` }} />
        </div>

        <p>
          Пройдено {completed} из {subjects.length} дисциплин
        </p>
      </div>

      {error && (
        <div className="cadets-error">{error}</div>
      )}

      {message && (
        <div className="cadet-success">{message}</div>
      )}

      <h2 className="section-title">
        Учебные дисциплины
      </h2>

      {loading ? (
        <div className="panel">Загрузка дисциплин...</div>
      ) : (
        subjects.map((subject) => (
          <SubjectCard
            key={subject.id}
            subject={subject}
            role={role}
            result={getResult(subject.id)}
            canEdit={canEdit && !error}
            saving={saving}
            onSave={saveSubject}
          />
        ))
      )}

      <CadetLessonHistory key={enrollment.id} enrollmentId={enrollment.id} role={role} />

      <div className="panel cadet-attestation">
        <h3>Итоговая аттестация</h3>

        <p>
          {status === "Ожидает аттестации"
            ? "Курсант допущен к аттестации."
            : percent === 100
            ? "Все учебные дисциплины пройдены."
            : "Для допуска необходимо пройти все дисциплины."}
        </p>

        {canEdit && (
          <button
            className="primary-button"
            disabled={
              !subjects.length || completed !== subjects.length || saving || loading
            }
            onClick={admitToExam}
          >
            Допустить к аттестации
          </button>
        )}
      </div>
    </div>
  );
}

function SubjectCard({
  subject,
  role,
  result,
  canEdit,
  saving,
  onSave,
}: {
  subject: Subject;
  role: string;
  result: Progress;
  canEdit: boolean;
  saving: boolean;
  onSave: (
    id: number,
    status: string,
    notes: string
  ) => Promise<void>;
}) {
  const [showMaterials, setShowMaterials] = useState(false);
  const [status, setStatus] = useState(result.status);
  const [notes, setNotes] = useState(result.notes || "");

  useEffect(() => {
    setStatus(result.status);
    setNotes(result.notes || "");
  }, [result.status, result.notes]);

  const changed =
    status !== result.status ||
    notes !== (result.notes || "");

  return (
    <div className="panel cadet-subject">
      <div className="cadet-subject-header">
        <div>
          <h3>{subject.name}</h3>
          <p>{subject.description}</p>
        </div>

        <span
          className={
            result.status === "Пройдено"
              ? "subject-status completed"
              : result.status === "В процессе"
              ? "subject-status in-progress"
              : "subject-status"
          }
        >
          {result.status}
        </span>
      </div>

      <button type="button" className="report-secondary-button" onClick={() => setShowMaterials(v => !v)} aria-expanded={showMaterials}>
        {showMaterials ? "Скрыть учебные материалы" : "Учебные материалы"}
      </button>
      {showMaterials && <TrainingMaterials role={role} subjectOnly={subject} />}

      <label>Результат подготовки</label>

      <select
        value={status}
        disabled={!canEdit || saving}
        onChange={(event) => setStatus(event.target.value)}
      >
        <option>Не пройдено</option>
        <option>В процессе</option>
        <option>Пройдено</option>
      </select>

      <label>Примечания инструктора</label>

      <textarea
        value={notes}
        disabled={!canEdit || saving}
        placeholder="Замечания и рекомендации..."
        onChange={(event) => setNotes(event.target.value)}
      />

      {canEdit && (
        <button
          className="primary-button"
          disabled={saving || !changed}
          onClick={() => onSave(subject.id, status, notes)}
        >
          {saving ? "Сохранение..." : "Сохранить результат"}
        </button>
      )}
    </div>
  );
}