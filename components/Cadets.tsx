
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import CadetCard from "./CadetCard";

type Person = {
  id: string;
  full_name: string;
  position_id: number | null;
  status: string;
};

type Position = {
  id: number;
  name: string;
};

type Enrollment = {
  id: string;
  personnel_id: string;
  instructor_id: string | null;
  status: string;
  enrolled_at: string;
};

type Progress = {
  enrollment_id: string;
  subject_id: number;
  status: string;
};

const statuses = [
  "На обучении",
  "Ожидает аттестации",
  "Повторная подготовка",
  "Выпущен",
  "Отчислен",
];

export default function Cadets({ role }: { role: string }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [selectedCadet, setSelectedCadet] = useState<Enrollment | null>(null);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [subjects, setSubjects] = useState<number[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("Все статусы");

  const [showForm, setShowForm] = useState(false);
  const [personnelId, setPersonnelId] = useState("");
  const [instructorId, setInstructorId] = useState("");

  const isManager = ["admin", "officer"].includes(role);
  const canEnroll = isManager || role === "instructor";

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.all([
        supabase
          .from("personnel")
          .select("id, full_name, position_id, status")
          .order("full_name"),

        supabase
          .from("positions")
          .select("id, name"),

        supabase
          .from("training_enrollments")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("training_progress")
          .select("enrollment_id, subject_id, status"),

        supabase
          .from("training_subjects")
          .select("id")
          .eq("is_active", true),
      ]);

      const failed = results.find((result) => result.error);

      if (failed?.error) {
        throw failed.error;
      }

      setPeople(results[0].data || []);
      setPositions(results[1].data || []);
      setEnrollments(results[2].data || []);
      setProgress(results[3].data || []);
      setSubjects(
        (results[4].data || []).map((item) => item.id)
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
    loadData();
  }, []);

  function getName(id: string | null) {
    if (!id) return "Не назначен";

    return people.find((person) => person.id === id)
      ?.full_name || "Нет доступа к сведениям";
  }

  function getProgress(id: string) {
    if (!subjects.length) return 0;

    const completed = new Set(
      progress
        .filter(
          (item) =>
            item.enrollment_id === id &&
            item.status === "Пройдено" &&
            subjects.includes(item.subject_id)
        )
        .map((item) => item.subject_id)
    ).size;

    return Math.round(completed / subjects.length * 100);
  }

  const instructorPositions = positions
    .filter((position) =>
      position.name.toLowerCase().includes("инструктор")
    )
    .map((position) => position.id);

  const instructors = people.filter(
    (person) =>
      person.position_id !== null &&
      instructorPositions.includes(person.position_id) &&
      person.status === "На службе"
  );

  const activeIds = enrollments
    .filter(
      (item) =>
        item.status !== "Выпущен" &&
        item.status !== "Отчислен"
    )
    .map((item) => item.personnel_id);

  const candidates = people.filter(
    (person) =>
      person.status === "На службе" &&
      !activeIds.includes(person.id)
  );

  async function enrollCadet() {
    if (!personnelId || saving || !canEnroll) return;

    setSaving(true);
    setError("");

    try {
      const { error } = await supabase
        .from("training_enrollments")
        .insert({
          personnel_id: personnelId,
          instructor_id: isManager
            ? instructorId || null
            : null,
          status: "На обучении",
        });

      if (error) throw error;

      setShowForm(false);
      setPersonnelId("");
      setInstructorId("");

      await loadData();
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
        "Не удалось зачислить курсанта."
      );
    } finally {
      setSaving(false);
    }
  }

  async function assignInstructor(
    enrollmentId: string,
    selectedId: string
  ) {
    if (!isManager || saving) return;

    setSaving(true);
    setError("");

    try {
      const { error } = await supabase
        .from("training_enrollments")
        .update({
          instructor_id: selectedId || null,
        })
        .eq("id", enrollmentId);

      if (error) throw error;

      await loadData();
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
        "Не удалось назначить инструктора."
      );
    } finally {
      setSaving(false);
    }
  }

  const filtered = enrollments.filter((item) => {
    const matchesSearch = getName(item.personnel_id)
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesStatus =
      filter === "Все статусы" ||
      item.status === filter;

    return matchesSearch && matchesStatus;
  });

if (selectedCadet) {
  return (
    <CadetCard
      key={selectedCadet.id}
      enrollment={selectedCadet}
      cadetName={getName(selectedCadet.personnel_id)}
      instructorName={getName(selectedCadet.instructor_id)}
      role={role}
      onBack={() => {
        setSelectedCadet(null);
        loadData();
      }}
    />
  );
}
  return (
    <div className="cadets-section">
      <div className="cadets-header">
        <div>
          <div className="eyebrow">
            УЧЕБНАЯ РОТА
          </div>
          <h2>Реестр курсантов</h2>
          <p>Учёт прохождения учебной подготовки</p>
        </div>

        {canEnroll && (
          <button
            className="primary-button"
            onClick={() => setShowForm(!showForm)}
          >
            {showForm
              ? "Отмена"
              : "+ Зачислить курсанта"}
          </button>
        )}
      </div>

      {error && (
        <div className="cadets-error">
          {error}
        </div>
      )}

      {showForm && canEnroll && (
        <form
          className="panel cadets-form"
          onSubmit={(event) => {
            event.preventDefault();
            enrollCadet();
          }}
        >
          <h3>Зачисление на обучение</h3>

          <label>Военнослужащий</label>

          <select
            value={personnelId}
            onChange={(event) =>
              setPersonnelId(event.target.value)
            }
            required
          >
            <option value="">
              Выберите военнослужащего
            </option>

            {candidates.map((person) => (
              <option key={person.id} value={person.id}>
                {person.full_name}
              </option>
            ))}
          </select>

          {isManager && (
            <>
              <label>Ответственный инструктор</label>

              <select
                value={instructorId}
                onChange={(event) =>
                  setInstructorId(event.target.value)
                }
              >
                <option value="">Не назначен</option>

                {instructors.map((person) => (
                  <option
                    key={person.id}
                    value={person.id}
                  >
                    {person.full_name}
                  </option>
                ))}
              </select>
            </>
          )}

          <button
            className="primary-button"
            disabled={saving || !personnelId}
            type="submit"
          >
            {saving ? "Сохранение..." : "Зачислить"}
          </button>
        </form>
      )}

      <div className="cadets-filters">
        <input
          placeholder="Поиск курсанта по ФИО..."
          value={search}
          onChange={(event) =>
            setSearch(event.target.value)
          }
        />

        <select
          value={filter}
          onChange={(event) =>
            setFilter(event.target.value)
          }
        >
          <option>Все статусы</option>

          {statuses.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="panel">
          Загрузка реестра...
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel cadets-empty">
          <h3>Курсанты не найдены</h3>
          <p>
            В реестре пока нет подходящих записей.
          </p>
        </div>
      ) : (
        <div className="cadets-table-wrapper">
          <table className="cadets-table">
            <thead>
              <tr>
                <th>ФИО курсанта</th>
                <th>Инструктор</th>
                <th>Дата зачисления</th>
                <th>Прогресс</th>
                <th>Статус</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td>
  <button
    className="cadet-name-button"
    onClick={() => setSelectedCadet(item)}
  >
    {getName(item.personnel_id)}
  </button>
</td>

                  <td>
                    {isManager &&
                    item.status !== "Выпущен" &&
                    item.status !== "Отчислен" ? (
                      <select
                        value={item.instructor_id || ""}
                        disabled={saving}
                        onChange={(event) =>
                          assignInstructor(
                            item.id,
                            event.target.value
                          )
                        }
                      >
                        <option value="">
                          Не назначен
                        </option>

                        {instructors.map((person) => (
                          <option
                            key={person.id}
                            value={person.id}
                          >
                            {person.full_name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      getName(item.instructor_id)
                    )}
                  </td>

                  <td>
                    {new Date(
                      item.enrolled_at + "T00:00:00"
                    ).toLocaleDateString("ru-RU")}
                  </td>

                  <td>
                    <div className="cadets-progress">
                      <div
                        style={{
                          width: `${getProgress(item.id)}%`,
                        }}
                      />
                    </div>

                    <span className="cadets-percent">
                      {getProgress(item.id)}%
                    </span>
                  </td>

                  <td>
                    <span className="cadets-status">
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
