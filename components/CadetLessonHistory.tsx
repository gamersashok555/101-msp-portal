"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import TrainingLessonDetails from "./TrainingLessonDetails";

type Lesson = { id: string; lesson_number: string; title: string; subject_name: string; lesson_type: string; lesson_date: string; instructor_full_name: string; instructor_rank: string | null };
export default function CadetLessonHistory({ enrollmentId, role }: { enrollmentId: string; role: string }) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    async function load() {
      try {
        const { data, error } = await supabase.from("training_lessons")
          .select("id,lesson_number,title,subject_name,lesson_type,lesson_date,instructor_full_name,instructor_rank,training_lesson_participants!inner(enrollment_id)")
          .eq("training_lesson_participants.enrollment_id", enrollmentId)
          .order("lesson_date", { ascending: false }).order("created_at", { ascending: false });
        if (error) throw error;
        if (active) setLessons((data || []) as Lesson[]);
      } catch (e) {
        if (active) setError((e as {message?: string})?.message || "Не удалось загрузить историю занятий");
      } finally { if (active) setLoading(false); }
    }
    void load(); return () => { active = false; };
  }, [enrollmentId, revision]);
  return <section className="journal-container">
    <h2 className="section-title">История посещённых занятий</h2>
    {warning && <div className="journal-error">{warning}</div>}
    {loading ? <div className="journal-empty">Загрузка истории...</div> : error ? <div className="journal-error">{error}<button type="button" className="journal-secondary-button" onClick={() => setRevision(x => x + 1)}>Повторить загрузку</button></div> : !lessons.length ? <div className="journal-empty">Посещённые занятия не зарегистрированы.</div> : <div className="journal-list">
      {lessons.map(lesson => <article className="journal-card" key={lesson.id}>
        <div className="journal-card-top"><span className="journal-number">{lesson.lesson_number}</span><span className="journal-date">{new Date(lesson.lesson_date + "T00:00:00").toLocaleDateString("ru-RU")}</span></div>
        <h3>{lesson.title}</h3><div className="journal-card-subject">{lesson.subject_name} · {lesson.lesson_type}</div>
        <div className="journal-instructor"><span>Инструктор</span><strong>{lesson.instructor_rank} {lesson.instructor_full_name}</strong></div>
        <div className="journal-card-footer"><button type="button" className="journal-details-button" onClick={() => setSelected(lesson.id)}>Подробнее →</button></div>
      </article>)}
    </div>}
    {selected && <TrainingLessonDetails lessonId={selected} role={role} onClose={() => setSelected(null)} onChanged={message => { setWarning(message || ""); setRevision(x => x + 1); }} />}
  </section>;
}
