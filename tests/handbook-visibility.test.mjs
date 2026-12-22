import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rankGroups, serviceTopics, handbookText, handbookTopicRows, splitHandbookGroups, canEditReference } from "../lib/referenceSections.ts";

test("rank and service cards omitted by RLS are not recreated as empty placeholders", () => {
  for (const definitions of [rankGroups, serviceTopics]) {
    const rows = definitions.slice(1).map(t => ({ topic_key: t.id, is_hidden: false, ...handbookText() }));
    assert.deepEqual(handbookTopicRows(definitions, rows).map(r => r.topic.id), definitions.slice(1).map(t => t.id));
    assert.deepEqual(handbookTopicRows(definitions, []), []);
  }
});

test("hidden cards are isolated by position ID, not title or unit, and retain text on restoration", () => {
  const groups = [
    { id: "unit-1", entries: [{ id: "position-1", title: "Командир", hidden: true, text: handbookText({ overview: "Сохранённое описание" }) }] },
    { id: "unit-2", entries: [{ id: "position-2", title: "Командир", hidden: false, text: handbookText() }] },
  ];
  const split = splitHandbookGroups(groups);
  assert.deepEqual(split.visible.map(g => g.id), ["unit-2"]);
  assert.deepEqual(split.hidden.map(g => g.id), ["unit-1"]);
  assert.equal(split.hidden[0].entries[0].text.overview, "Сохранённое описание");
  const restored = splitHandbookGroups(groups.map(g => ({ ...g, entries: g.entries.map(e => ({ ...e, hidden: false })) })));
  assert.equal(restored.visible[0].entries[0].text.overview, "Сохранённое описание");
  assert.deepEqual(restored.hidden, []);
});

test("officers/admins alone may see management controls", () => {
  for (const role of ["", "visitor", "instructor", "officer", "admin"]) assert.equal(canEditReference(role), role === "officer" || role === "admin");
});

test("visibility migration protects public reads and privileged writes without altering OShS or text", () => {
  const sql = readFileSync(new URL("../supabase/manual/07-handbook-visibility.sql", import.meta.url), "utf8").replace(/^--.*$/gm, "");
  assert.equal((sql.match(/add column if not exists is_hidden boolean not null default false/g) ?? []).length, 2);
  assert.match(sql, /as restrictive\s+for select to anon using \(not is_hidden\)/);
  assert.match(sql, /as restrictive\s+for select to authenticated using \(not is_hidden or public\.portal_reference_can_edit\(false\)\)/);
  assert.match(sql, /and not coalesce\(n\.is_hidden, false\)/);
  assert.equal((sql.match(/if not public\.portal_reference_can_edit\(false\) then/g) ?? []).length, 2);
  assert.match(sql, /grant execute on function public\.get_managed_handbook_positions\(\) to authenticated/);
  assert.match(sql, /grant execute on function public\.set_portal_handbook_entry_hidden\(text, bigint, boolean\) to authenticated/);
  assert.match(sql, /on conflict \(position_id\) do update set is_hidden = excluded\.is_hidden/);
  assert.match(sql, /set is_hidden = p_hidden\s+where topic_key = p_topic_key/);
  assert.match(sql, /public\.portal_reference_active_position\(p_position_id\)/);
  assert.doesNotMatch(sql, /\b(delete from|truncate|drop table)\b/i);
  assert.doesNotMatch(sql, /(?:update|insert into|alter table)\s+public\.(?:positions|units|personnel)\b/i);
  assert.doesNotMatch(sql, /set\s+(overview|duties|powers|subordination)\s*=/i);
});
