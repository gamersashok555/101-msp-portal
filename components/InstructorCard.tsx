"use client";

import { KMB_ENABLED } from "@/lib/features";
import { useEffect, useState } from "react";
import TrainingLessonDetails from "./TrainingLessonDetails";
import { supabase } from "@/lib/supabase";
import { kmbRpc, type StaffOverview } from "@/lib/kmb";

type Cadet = { enrollment_id: string; personnel_id: string; full_name: string; rank: string | null; status: string; enrolled_at: string };

type Lesson = { id: string; lesson_number: string; title: string; subject_name: string; lesson_type: string; lesson_date: string; participants_count: number };

type Exam = { id: string; enrollment_id: string | null; personnel_id: string; full_name: string; rank: string | null; title: string; score: number; passed: boolean; attempt_number: number | null; created_at: string };

type Graduate = { enrollment_id: string; personnel_id: string; full_name: string; rank: string | null; enrolled_at: string; completed_at: string | null; order_id: string | null; order_number: string | null; order_date: string | null };

type Details = {
  instructor: { id: string; full_name: string; rank: string | null; position: string | null; unit: string | null; status: string | null; enlistment_date: string | null };
  statistics: { active_cadets: number; graduated_cadets: number; lessons_count: number; exams_count: number; passed_exams: number; failed_exams: number };
  cadets: Cadet[]; lessons: Lesson[]; exams: Exam[]; graduates: Graduate[];
  can_manage: boolean;
};

type Props = { instructorId: string; role: string; onBack: () => void };

function EnabledInstructorCard({ instructorId, role, onBack }: Props) {
  const [data, setData] = useState<Details | null>(null);
  const [overview, setOverview] = useState<StaffOverview|null>(null);
  const [overviewError,setOverviewError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [showCadets, setShowCadets] = useState(false);
  const [search, setSearch] = useState("");
  const [showLessons, setShowLessons] = useState(false);
  const [lessonSearch, setLessonSearch] = useState("");
  const [lessonType, setLessonType] = useState("");
  const [selectedLesson, setSelectedLesson] = useState<string | null>(null);
  const [showExams, setShowExams] = useState(false);
  const [examSearch, setExamSearch] = useState("");
  const [examResult, setExamResult] = useState("");
  const filteredExams = (data?.exams || []).filter(ex =>
    (!examResult || (examResult === "passed" ? ex.passed === true : ex.passed === false)) &&
    [ex.full_name, ex.rank, ex.title].some(v => (v || "").toLowerCase().includes(examSearch.trim().toLowerCase()))
  );
  const [showGraduates, setShowGraduates] = useState(false);
  const [graduateSearch, setGraduateSearch] = useState("");
  const filteredGraduates = (data?.graduates || []).filter(g =>
    [g.full_name, g.rank, g.order_number].some(v => (v || "").toLowerCase().includes(graduateSearch.trim().toLowerCase()))
  );
  const [warning, setWarning] = useState("");
  const filteredLessons = (data?.lessons || []).filter(l =>
    (!lessonType || l.lesson_type === lessonType) &&
    [l.title, l.subject_name, l.lesson_number].some(v => (v || "").toLowerCase().includes(lessonSearch.trim().toLowerCase()))
  );
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(""); setData(null);
    async function load() {
      try {
        const [result, stats] = await Promise.all([supabase.rpc("get_instructor_details", { p_instructor_id: instructorId }), kmbRpc<StaffOverview[]>("kmb_staff_overview").then(data=>({data,error:""})).catch(()=>({data:[],error:"Не удалось загрузить показатели КМБ."}))]);
        if (!cancelled) {setOverview(stats.data.find(x=>x.personnel_id===instructorId)||null);setOverviewError(stats.error);}
        if (result.error) throw result.error;
        if (!result.data?.instructor || !result.data?.statistics) throw new Error("Некорректный ответ сервера.");
        if (!cancelled) setData(result.data as Details);
      } catch (err) {
        if (!cancelled) setError((err as { message?: string })?.message || "Не удалось загрузить карточку.");
      } finally { if (!cancelled) setLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, [instructorId, role, reload]);
  const stats = data ? [
    ["Закреплено курсантов", data.statistics.active_cadets],
    ["Выпущено курсантов", data.statistics.graduated_cadets],
    ["Проведено занятий", data.statistics.lessons_count],
    ["Проведено аттестаций", data.statistics.exams_count],
    ["Успешные аттестации", data.statistics.passed_exams],
    ["Неуспешные аттестации", data.statistics.failed_exams],
  ] : [];
  return <div className="cadet-card">
    <button type="button" className="logout-button" onClick={onBack}>← Вернуться в реестр инструкторов</button>
    {warning && <div className="journal-error" role="alert">{warning}</div>}
    {loading ? <div className="panel">Загрузка карточки...</div> : error ? <div className="journal-error" role="alert"><p>{error}</p><button type="button" className="journal-secondary-button" onClick={() => setReload(v => v + 1)}>Повторить</button></div> : data && <>
      <div className="panel cadet-card-header">
        <div className="eyebrow">КАРТОЧКА ИНСТРУКТОРА</div>
        <h1>{data.instructor.full_name}</h1>
        <span className="cadets-status">{data.instructor.status || "Статус не указан"}</span>
        <div className="cadet-card-info">
          <div><span>Воинское звание</span><strong>{data.instructor.rank || "—"}</strong></div>
          <div><span>Должность</span><strong>{data.instructor.position || "—"}</strong></div>
          <div><span>Подразделение</span><strong>{data.instructor.unit || "—"}</strong></div>
          <div><span>Дата зачисления на службу</span><strong>{data.instructor.enlistment_date ? new Date(data.instructor.enlistment_date + "T00:00:00").toLocaleDateString("ru-RU") : "—"}</strong></div>
        </div>
      </div>
      {overview && <><h2 className="section-title">Показатели КМБ</h2><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}>{[["Закреплено курсантов",overview.active_cadets],["КМБ пройден",overview.passed_cadets],["Завершено проведений",overview.completed_sessions]].map(([label,value])=><div key={label} className="panel"><div className="eyebrow">{label}</div><h2>{value}</h2></div>)}</div></>}
      {overviewError && <p className="journal-muted">{overviewError}</p>}
      <h2 className="section-title">Учебная деятельность (прежний учёт)</h2>
      <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(180px, 1fr))", gap:12}}>
        {stats.map(([label, value]) => <div className="panel" key={label}><div className="eyebrow">{label}</div><h2>{value}</h2></div>)}
      </div>
      <div className="panel">
        <h3>Разделы карточки</h3>
        <button type="button" className="journal-secondary-button" aria-expanded={showCadets} onClick={() => setShowCadets(v => !v)}>{showCadets ? "Скрыть закреплённых курсантов" : "Закреплённые курсанты"} ({data.cadets.length})</button>
        {showCadets && <div className="journal-list" style={{marginTop: 12}}>
          <input className="journal-search" aria-label="Поиск курсантов" placeholder="Поиск по ФИО, званию или статусу..." value={search} onChange={e => setSearch(e.target.value)} />
          {data.cadets.filter(c => [c.full_name, c.rank, c.status].some(v => (v || "").toLowerCase().includes(search.trim().toLowerCase()))).map(c => <div className="journal-card" key={c.enrollment_id}>
            <div className="journal-card-top"><strong>{c.full_name}</strong><span className="cadets-status">{c.status}</span></div>
            <p>{c.rank || "Звание не указано"}</p>
            <p>Дата зачисления: {c.enrolled_at ? new Date(c.enrolled_at + "T00:00:00").toLocaleDateString("ru-RU") : "—"}</p>
          </div>)}
          {!data.cadets.some(c => [c.full_name, c.rank, c.status].some(v => (v || "").toLowerCase().includes(search.trim().toLowerCase()))) && <p className="journal-empty">{data.cadets.length ? "Курсанты не найдены." : "Нет закреплённых курсантов."}</p>}
          {data.can_manage && <p className="journal-muted">Назначение и смена инструктора выполняются в реестре курсантов.</p>}
        </div>}
        <button type="button" className="journal-secondary-button" aria-expanded={showLessons} onClick={() => setShowLessons(v => !v)}>{showLessons ? "Скрыть историю занятий" : "История проведённых занятий"} ({data.lessons.length})</button>
        {showLessons && <div className="journal-list" style={{marginTop: 12}}>
          <input className="journal-search" aria-label="Поиск занятий" placeholder="Поиск по номеру, теме или дисциплине..." value={lessonSearch} onChange={e => setLessonSearch(e.target.value)} />
          <select aria-label="Вид занятия" value={lessonType} onChange={e => setLessonType(e.target.value)}>
            <option value="">Все виды занятий</option>
            {Array.from(new Set(data.lessons.map(l => l.lesson_type))).map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          {filteredLessons.map(l => <div className="journal-card" key={l.id}>
            <div className="journal-card-top"><span className="journal-number">{l.lesson_number}</span><span className="journal-date">{new Date(l.lesson_date + "T00:00:00").toLocaleDateString("ru-RU")}</span></div>
            <h3>{l.title}</h3>
            <p className="journal-card-subject">{l.subject_name} · {l.lesson_type}</p>
            <div className="journal-card-footer"><span className="journal-card-meta">Участников: {l.participants_count}</span><button type="button" className="journal-details-button" onClick={() => setSelectedLesson(l.id)}>Подробнее</button></div>
          </div>)}
          {!filteredLessons.length && <p className="journal-empty">{data.lessons.length ? "Занятия не найдены." : "Нет зарегистрированных занятий."}</p>}
        </div>}
        <button type="button" className="journal-secondary-button" aria-expanded={showExams} onClick={() => setShowExams(v => !v)}>{showExams ? "Скрыть историю аттестаций" : "История аттестаций"} ({data.exams.length})</button>
        {showExams && <div className="journal-list" style={{marginTop: 12}}>
          <input className="journal-search" aria-label="Поиск аттестаций" placeholder="Поиск по ФИО, званию или названию..." value={examSearch} onChange={e => setExamSearch(e.target.value)} />
          <select aria-label="Результат аттестации" value={examResult} onChange={e => setExamResult(e.target.value)}>
            <option value="">Все результаты</option>
            <option value="passed">Успешные</option>
            <option value="failed">Неуспешные</option>
          </select>
          {filteredExams.map(ex => <div className="journal-card" key={ex.id}>
            <div className="journal-card-top"><strong>{ex.full_name}</strong><span className={ex.passed ? "subject-status completed" : "subject-status"}>{ex.passed ? "Сдана" : "Не сдана"}</span></div>
            <p>{ex.rank || "Звание не указано"}</p>
            <h3>{ex.title}</h3>
            <p>Результат: {ex.score} / 100 баллов</p>
            <p>Попытка: {ex.attempt_number ?? "Не указана"}</p>
            <p>Дата: {ex.created_at ? new Date(ex.created_at).toLocaleString("ru-RU") : "—"}</p>
          </div>)}
          {!filteredExams.length && <p className="journal-empty">{data.exams.length ? "Аттестации не найдены." : "Нет проведённых аттестаций."}</p>}
        </div>}
        <button type="button" className="journal-secondary-button" aria-expanded={showGraduates} onClick={() => setShowGraduates(v => !v)}>{showGraduates ? "Скрыть историю выпуска" : "Выпущенные курсанты"} ({data.graduates.length})</button>
        {showGraduates && <div className="journal-list" style={{marginTop: 12}}>
          <input className="journal-search" aria-label="Поиск выпущенных курсантов" placeholder="Поиск по ФИО, званию или номеру приказа..." value={graduateSearch} onChange={e => setGraduateSearch(e.target.value)} />
          {filteredGraduates.map(g => <div className="journal-card" key={g.enrollment_id}>
            <div className="journal-card-top"><strong>{g.full_name}</strong><span className="subject-status completed">Выпущен</span></div>
            <p>{g.rank || "Звание не указано"}</p>
            <p>Дата зачисления: {g.enrolled_at ? new Date(g.enrolled_at + "T00:00:00").toLocaleDateString("ru-RU") : "—"}</p>
            <p>Дата выпуска: {g.completed_at ? new Date(g.completed_at + "T00:00:00").toLocaleDateString("ru-RU") : "—"}</p>
            <p>Приказ: {g.order_number || "Не указан"}{g.order_date ? ` от ${new Date(g.order_date + "T00:00:00").toLocaleDateString("ru-RU")}` : ""}</p>
          </div>)}
          {!filteredGraduates.length && <p className="journal-empty">{data.graduates.length ? "Курсанты не найдены." : "Нет выпущенных курсантов."}</p>}
        </div>}
      </div>
    </>}
    {selectedLesson && <TrainingLessonDetails lessonId={selectedLesson} role={role} onClose={() => setSelectedLesson(null)} onChanged={message => { setWarning(message || ""); setReload(v => v + 1); }} />}
  </div>;
}

export default function InstructorCard(props: Parameters<typeof EnabledInstructorCard>[0]) {
  return KMB_ENABLED ? <EnabledInstructorCard {...props} /> : null;
}
