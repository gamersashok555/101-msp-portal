import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  rankGroups, serviceTopics, handbookText, groupHandbookPositions, canEditReference,
  canDeleteAward, REFERENCE_NEW_MS, newBadgeDuration, awardImageExtension, awardCategories,
} from "../lib/referenceSections.ts";

test("rank groups are consolidated, with one officer group and no highest officers", () => {
  assert.deepEqual(rankGroups.map(g => g.title), ["Рядовой состав", "Сержантский состав", "Состав прапорщиков", "Офицерский состав"]);
  assert.equal(serviceTopics.length, 5);
  assert.deepEqual(awardCategories.map(c => c.id), ["state_high", "order", "medal", "badge"]);
});

test("permissions: only officers and administrators edit; only admins delete awards", () => {
  for (const role of ["", "visitor", "soldier", "instructor", "officer", "admin"]) {
    assert.equal(canEditReference(role), ["officer", "admin"].includes(role));
    assert.equal(canDeleteAward(role), role === "admin");
  }
});

test("positions follow live unit and position IDs, not hardcoded names", () => {
  const pos = (position_id, unit_id, unit_name, position_name) => ({ position_id, unit_id, unit_name, position_name, ...handbookText() });
  const result = groupHandbookPositions([
    pos(3, 10, "Командование полка", "Командир полка"),
    pos(5, 10, "Командование полка", "Начальник штаба полка"),
    pos(7, 11, "1-я мотострелковая рота", "Командир роты"),
    pos(8, 11, "1-я мотострелковая рота", "Командир разведывательного взвода"),
  ]);
  assert.deepEqual(result.map(g => g.positions.map(p => p.position_id)), [[3, 5], [7, 8]]);
  assert.equal(handbookText({ duties: "Данные" }).duties, "Данные");
  assert.equal(handbookText().subordination, "");
});

test("new badge lasts at most 14 days; expired/invalid duration is hidden", () => {
  assert.equal(REFERENCE_NEW_MS, 1209600000);
  assert.equal(newBadgeDuration(REFERENCE_NEW_MS + 1), REFERENCE_NEW_MS);
  for (const invalid of [-1, 0, null, NaN, undefined, "1234"]) assert.equal(newBadgeDuration(invalid), 0);
  assert.equal(newBadgeDuration(500), 500);
});

test("images allow JPG, PNG and WebP but never SVG or PDF", () => {
  assert.equal(awardImageExtension("image/jpeg"), "jpg");
  assert.equal(awardImageExtension("image/png"), "png");
  assert.equal(awardImageExtension("image/webp"), "webp");
  assert.equal(awardImageExtension("image/svg+xml"), undefined);
  assert.equal(awardImageExtension("application/pdf"), undefined);
});

test("migration separates public information from protected writes and never stores staff information", () => {
  const sql = readFileSync(new URL("../supabase/manual/04-reference-sections.sql", import.meta.url), "utf8");
  assert.match(sql, /portal_awards for delete to authenticated\s+using \(public.portal_reference_can_edit\(true\)\)/);
  assert.match(sql, /portal_awards for insert to authenticated\s+with check \(public.portal_reference_can_edit\(false\)\)/);
  assert.match(sql, /p\.id = auth\.uid\(\).*not coalesce\(p\.is_blocked, false\)/);
  assert.match(sql, /public\.is_regiment_member\(\)/);
  assert.match(sql, /where p\.is_active is true and u\.is_active is true/);
  assert.match(sql, /grant execute on function public\.get_public_handbook_positions\(\) to anon, authenticated/);
  assert.match(sql, /on conflict \(id\) do nothing/);
  assert.match(sql, /interval '336 hours'/);
  assert.doesNotMatch(sql.replace(/^--.*$/gm, ""), /personnel_count|profile_id|full_name|vacancies/);
  assert.doesNotMatch(sql, /delete from public\.positions|update public\.positions|alter table public\.positions/);
});

test("highest state awards are a separate category and the migration preserves existing categories", () => {
  const high = awardCategories.find(c => c.id === "state_high");
  assert.equal(high?.tab, "Высшие государственные награды");
  assert.equal(high?.label, "Высшая государственная награда");
  const sql = readFileSync(new URL("../supabase/manual/06-high-state-awards.sql", import.meta.url), "utf8");
  assert.match(sql, /check \(category in \('order', 'medal', 'badge', 'state_high'\)\)/);
  assert.doesNotMatch(sql, /delete from|truncate|drop table|update public\.portal_awards/i);
});
