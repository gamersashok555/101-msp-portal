"use client";

import AdminRecordDelete from "@/components/AdminRecordDelete";
import { SteamBadge, SteamLinkDialog, usePersonnelSteam } from "@/components/PersonnelSteam";

import { useEffect, useState } from "react";
import { supabase as signedInSupabase } from "@/lib/supabase";
import { publicSupabase } from "@/lib/publicSupabase";

type Rank = {
  id: number;
  name: string;
};

type Unit = {
  id: number;
  name: string;
};

type Position = {
  id: number;
  name: string;
  unit_id: number;
};

type Soldier = {
  id: string;
  full_name: string;
  rank_id: number | null;
  unit_id: number | null;
  position_id: number | null;
  status: string;
  enlistment_date: string;
};

const emptyForm = {
  full_name: "",
  rank_id: "",
  unit_id: "",
  position_id: "",
  status: "На службе",
};

export default function Personnel({ role, initialCreate = false }: { role: string; initialCreate?: boolean }) {
  const supabase = role ? signedInSupabase : publicSupabase;
    const [personnel, setPersonnel] = useState<Soldier[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState("");
  const [rankFilter, setRankFilter] = useState("");

  const [modal, setModal] = useState(initialCreate && ["admin", "officer"].includes(role));
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const canManage = role === "admin" || role === "officer";
  const showSteam = ["admin", "officer", "instructor"].includes(role);
  const steam = usePersonnelSteam(showSteam);
  const [steamTarget, setSteamTarget] = useState<Soldier | null>(null);
  const onServer = personnel.filter(member => steam.records[member.id]?.status === "server").length;
  const inGmod = personnel.filter(member => ["server", "gmod"].includes(steam.records[member.id]?.status ?? "")).length;

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.all([
        supabase.from(role ? "personnel" : "public_personnel_registry").select("*").order("full_name"),
        supabase.from("ranks").select("*").order("hierarchy"),
        supabase.from("units").select("*").order("id"),
        supabase.from("positions").select("*").order("id"),
      ]);

      const failed = results.find((result) => result.error);

      if (failed?.error) {
        setError(failed.error.message);
        return;
      }

      setPersonnel(results[0].data || []);
      setRanks(results[1].data || []);
      setUnits(results[2].data || []);
      setPositions(results[3].data || []);
    } catch {
      setError("Не удалось загрузить данные.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm });
    setError("");
    setModal(true);
  }

  function openEdit(soldier: Soldier) {
    setEditing(soldier.id);
    setForm({
      full_name: soldier.full_name,
      rank_id: String(soldier.rank_id || ""),
      unit_id: String(soldier.unit_id || ""),
      position_id: String(soldier.position_id || ""),
      status: ["На службе", "В отпуске"].includes(soldier.status) ? soldier.status : "",
    });
    setError("");
    setModal(true);
  }

  async function saveSoldier(e: React.FormEvent) {
    e.preventDefault();

    if (!canManage || saving) return;

    if (!form.full_name.trim()) {
      setError("Введите ФИО военнослужащего.");
      return;
    }

    setSaving(true);
    setError("");

    const payload = {
      full_name: form.full_name.trim(),
      rank_id: Number(form.rank_id) || null,
      unit_id: Number(form.unit_id) || null,
      position_id: Number(form.position_id) || null,
      status: form.status,
    };

    try {
      const result = editing
        ? await supabase
            .from("personnel")
            .update(payload)
            .eq("id", editing)
        : await supabase
            .from("personnel")
            .insert(payload);

      if (result.error) {
        setError(result.error.message);
        return;
      }

      setModal(false);
      await loadData();
    } catch {
      setError("Не удалось сохранить запись.");
    } finally {
      setSaving(false);
    }
  }

  const filtered = personnel.filter((soldier) => {
    return (
      soldier.full_name
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!unitFilter ||
        String(soldier.unit_id) === unitFilter) &&
      (!rankFilter ||
        String(soldier.rank_id) === rankFilter)
    );
  });

  const availablePositions = positions.filter(
    (position) => String(position.unit_id) === form.unit_id
  );

  return (
    <section className="personnel-page">
      <div className="personnel-heading">
        <div>
          <div className="personnel-eyebrow">
            КАДРОВЫЙ УЧЁТ
          </div>
          <h1>Личный состав</h1>
          <p>Единый реестр военнослужащих полка</p>
        </div>

        {canManage && (
          <button
            className="primary-button"
            onClick={openCreate}
          >
            + Добавить военнослужащего
          </button>
        )}
      </div>

      <div className="personnel-filters">
        <input
          placeholder="Поиск по ФИО..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
        >
          <option value="">Все подразделения</option>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.name}
            </option>
          ))}
        </select>

        <select
          value={rankFilter}
          onChange={(e) => setRankFilter(e.target.value)}
        >
          <option value="">Все звания</option>
          {ranks.map((rank) => (
            <option key={rank.id} value={rank.id}>
              {rank.name}
            </option>
          ))}
        </select>
      </div>

      {showSteam && (
        <div className="steam-summary">
          <div className="steam-summary-counts">
            <span>На RP-сервере: <strong>{steam.ready ? onServer : "—"}</strong></span>
            <span>В Garry’s Mod: <strong>{steam.ready ? inGmod : "—"}</strong></span>
          </div>
          <button type="button" className="personnel-edit" onClick={() => void steam.refresh()}>Обновить статусы</button>
          {steam.warning && <p className="steam-summary-warning" role="status">{steam.warning}</p>}
          <small>Подсчёт по подтверждённым данным Steam; обновление раз в минуту.</small>
        </div>
      )}
      {error && !modal && (
        <div className="login-error">{error}</div>
      )}

      {([true,false] as const).map(command => {
        const members = filtered.filter(soldier => (units.find(u => u.id === soldier.unit_id)?.name.trim().toLowerCase() === "командование полка") === command);
        return <div key={String(command)} style={{marginBottom:24}}>
        <h2 style={{fontSize:18,margin:"16px 0 12px"}}>{command ? "Командный состав" : "Основной состав"} · {members.length}</h2>
      <div className="personnel-table-wrapper">
        <table className="personnel-table">
          <thead>
            <tr>
              <th>ФИО</th>
              <th>Подразделение</th>
              <th>Статус</th>
              {showSteam && <th>Игровой статус</th>}
              {canManage && <th>Действия</th>}
            </tr>
          </thead>

          <tbody>
            {members.map((soldier) => (
              <tr key={soldier.id}>
                <td><strong>{soldier.full_name}</strong><div style={{opacity:0.75,fontSize:13,marginTop:4}}>{ranks.find(r=>r.id===soldier.rank_id)?.name || "—"} · {positions.find(p=>p.id===soldier.position_id)?.name || "—"}</div></td>
                <td>{units.find(u=>u.id===soldier.unit_id)?.name || "—"}</td>
                <td>
                  <span className={`personnel-status ${soldier.status === "На службе" ? "personnel-on-duty" : soldier.status === "В отпуске" ? "personnel-on-leave" : "personnel-legacy"}`}>
                    {soldier.status}
                  </span>
                </td>

                {showSteam && <td><SteamBadge status={steam.ready ? steam.records[soldier.id]?.status ?? "unlinked" : steam.warning ? "unknown" : undefined}/></td>}
                {canManage && (
                  <td>
                    <button
                      className="personnel-edit"
                      onClick={() => openEdit(soldier)}
                    >
                      Изменить
                    </button>
                    {showSteam && <button type="button" className="personnel-edit steam-link-button" disabled={!steam.ready}
                      onClick={() => setSteamTarget(soldier)}>{steam.records[soldier.id]?.steamId64 ? "Steam" : "Привязать Steam"}</button>}
                    <AdminRecordDelete role={role} category="personnel" id={String(soldier.id)} label={soldier.full_name} onDeleted={loadData}/>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {loading ? (
          <div className="personnel-empty">
            Загрузка личного состава...
          </div>
        ) : members.length === 0 ? (
          <div className="personnel-empty">
            <h3>Записи не найдены</h3>
            <p>
              {personnel.length === 0
                ? "В реестре пока нет военнослужащих."
                : "Попробуйте изменить параметры поиска."}
            </p>
          </div>
        ) : null}
      </div>

      </div>; })}

      {showSteam && canManage && steamTarget && (
        <SteamLinkDialog key={steamTarget.id} personnelId={steamTarget.id} name={steamTarget.full_name}
          steamId64={steam.records[steamTarget.id]?.steamId64} onClose={() => setSteamTarget(null)}
          onSaved={() => { setSteamTarget(null); void steam.refresh(); }}/>
      )}
      {modal && (
        <div className="personnel-overlay">
          <div
            className="personnel-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="personnel-modal-title"
          >
            <div className="personnel-modal-heading">
              <h2 id="personnel-modal-title">
                {editing
                  ? "Редактирование записи"
                  : "Добавление военнослужащего"}
              </h2>

              <button
                type="button"
                disabled={saving}
                onClick={() => setModal(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={saveSoldier}>
              <label>ФИО персонажа</label>
              <input
                required
                placeholder="Фамилия Имя Отчество"
                value={form.full_name}
                onChange={(e) =>
                  setForm({
                    ...form,
                    full_name: e.target.value,
                  })
                }
              />

              <label>Воинское звание</label>
              <select
                required
                value={form.rank_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    rank_id: e.target.value,
                  })
                }
              >
                <option value="">Выберите звание</option>
                {ranks.map((rank) => (
                  <option key={rank.id} value={rank.id}>
                    {rank.name}
                  </option>
                ))}
              </select>

              <label>Подразделение</label>
              <select
                required
                value={form.unit_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    unit_id: e.target.value,
                    position_id: "",
                  })
                }
              >
                <option value="">
                  Выберите подразделение
                </option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))}
              </select>

              <label>Должность</label>
              <select
                required
                disabled={!form.unit_id}
                value={form.position_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    position_id: e.target.value,
                  })
                }
              >
                <option value="">Выберите должность</option>
                {availablePositions.map((position) => (
                  <option
                    key={position.id}
                    value={position.id}
                  >
                    {position.name}
                  </option>
                ))}
              </select>

              <label>Статус</label>
              <select
                required
                value={form.status}
                onChange={(e) =>
                  setForm({
                    ...form,
                    status: e.target.value,
                  })
                }
              >
                <option value="" disabled>Выберите статус</option>
                <option>На службе</option>
                <option>В отпуске</option>
              </select>

              {error && (
                <div className="login-error">{error}</div>
              )}

              <div className="personnel-modal-actions">
                <button
                  type="button"
                  className="personnel-edit"
                  disabled={saving}
                  onClick={() => setModal(false)}
                >
                  Отмена
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving}
                >
                  {saving ? "Сохранение..." : "Сохранить"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
