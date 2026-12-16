"use client";

import { useEffect, useState } from "react";
import InstructorCard from "./InstructorCard";
import { supabase } from "@/lib/supabase";

type Instructor = {
  id: string;
  full_name: string;
  rank: string | null;
  position: string | null;
  unit: string | null;
  status: string | null;
  is_own: boolean;
  active_cadets: number;
  lessons_count: number;
  can_view_details: boolean;
};

type Props = { role: string; onOpenInstructor?: (id: string) => void };

export default function Instructors({ role, onOpenInstructor }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [items, setItems] = useState<Instructor[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    async function load() {
      try {
        const { data, error } = await supabase.rpc("get_instructors_registry");
        if (error) throw error;
        if (!Array.isArray(data)) throw new Error("Некорректный ответ сервера.");
        if (!cancelled) setItems(data as Instructor[]);
      } catch (err) {
        if (!cancelled) setError((err as { message?: string })?.message || "Не удалось загрузить реестр.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [role, reload]);

  const query = search.trim().toLocaleLowerCase("ru-RU");
  const visible = items.filter(item => [item.full_name, item.rank, item.position, item.unit].some(value => (value || "").toLocaleLowerCase("ru-RU").includes(query)));

  if (selectedId) return <InstructorCard instructorId={selectedId} role={role} onBack={() => { setSelectedId(null); setReload(v => v + 1); }} />;

  return (
    <div className="journal-container">
      <div className="journal-header">
        <div>
          <h1>Инструкторский состав</h1>
          <p>101-й гвардейский мотострелковый полк</p>
        </div>
      </div>
      <div className="journal-filters">
        <input className="journal-search" aria-label="Поиск инструктора" placeholder="Поиск по ФИО, званию, должности..." value={search} onChange={event => setSearch(event.target.value)} />
        {search && <button type="button" className="journal-secondary-button" onClick={() => setSearch("")}>Сбросить поиск</button>}
      </div>
      {loading ? <div className="journal-empty">Загрузка реестра...</div> : error ? (
        <div className="journal-error" role="alert">
          <p>{error}</p>
          <button type="button" className="journal-secondary-button" onClick={() => setReload(value => value + 1)}>Повторить</button>
        </div>
      ) : visible.length === 0 ? (
        <div className="journal-empty">{query ? "По вашему запросу ничего не найдено." : "В реестре пока нет инструкторов."}</div>
      ) : (
        <div className="journal-list">
          {visible.map(item => (
            <article key={item.id} className="journal-card">
              <div className="journal-card-top">
                <span className="journal-number">{item.rank || "Звание не указано"}</span>
                {item.is_own && <span className="journal-date">Ваша карточка</span>}
              </div>
              <h3>{item.full_name}</h3>
              <p className="journal-card-subject">{item.position || "Должность не указана"}</p>
              <p className="journal-instructor">{item.unit || "Подразделение не указано"}</p>
              <span className="cadets-status">{item.status || "Статус не указан"}</span>
              <div className="journal-card-footer">
                <div className="journal-card-meta">
                  <span>Закреплено курсантов: <strong>{item.active_cadets}</strong></span>
                  <span>Проведено занятий: <strong>{item.lessons_count}</strong></span>
                </div>
                {item.can_view_details && (
                  <button type="button" className="journal-details-button" onClick={() => onOpenInstructor ? onOpenInstructor(item.id) : setSelectedId(item.id)}>Открыть карточку</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
