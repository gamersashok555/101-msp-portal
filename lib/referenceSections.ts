export const AWARDS_SECTION = "Награды и знаки отличия";
export const HANDBOOK_SECTION = "Справочник военнослужащего";
export const REFERENCE_NEW_MS = 14 * 24 * 60 * 60 * 1000;
export const AWARD_IMAGES_BUCKET = "portal-award-images";
export const MAX_AWARD_IMAGE_SIZE = 5 * 1024 * 1024;

export const awardCategories = [
  { id: "state_high", label: "Высшая государственная награда", tab: "Высшие государственные награды" },
  { id: "order", label: "Орден", tab: "Ордена" },
  { id: "medal", label: "Медаль", tab: "Медали" },
  { id: "badge", label: "Знак отличия", tab: "Знаки отличия" },
] as const;
export type AwardCategory = typeof awardCategories[number]["id"];
export type Award = { id: string; name: string; category: AwardCategory; description: string; image_path: string | null };

export const rankGroups = [
  { id: "enlisted", title: "Рядовой состав" },
  { id: "sergeants", title: "Сержантский состав" },
  { id: "warrant_officers", title: "Состав прапорщиков" },
  { id: "officers", title: "Офицерский состав" },
] as const;
export const serviceTopics = [
  { id: "service", title: "Порядок прохождения службы" },
  { id: "cadet_training", title: "Обучение курсантов" },
  { id: "promotion", title: "Порядок повышения в звании" },
  { id: "appointment", title: "Назначение на должность" },
  { id: "subordination", title: "Служебная субординация" },
] as const;

export const handbookFields = [
  { id: "overview", label: "Общие положения" },
  { id: "duties", label: "Основные обязанности" },
  { id: "powers", label: "Полномочия" },
  { id: "subordination", label: "Подчинённость" },
] as const;
export type HandbookField = typeof handbookFields[number]["id"];
export type HandbookText = Record<HandbookField, string>;
export type Topic = HandbookText & { topic_key: string; is_hidden: boolean };
export type HandbookPosition = HandbookText & { position_id: number; unit_id: number; unit_name: string; position_name: string; is_hidden?: boolean };

export const emptyHandbookText: HandbookText = { overview: "", duties: "", powers: "", subordination: "" };
export function handbookText(row?: Partial<HandbookText>): HandbookText {
  return { overview: row?.overview ?? "", duties: row?.duties ?? "", powers: row?.powers ?? "", subordination: row?.subordination ?? "" };
}
export function canEditReference(role: string) { return role === "officer" || role === "admin"; }
export function handbookTopicRows(definitions: readonly { id: string; title: string }[], rows: Topic[]) {
  // A missing row may be intentionally hidden by RLS; never recreate a placeholder.
  const byKey = new Map(rows.map(row => [row.topic_key, row]));
  return definitions.flatMap(topic => {
    const row = byKey.get(topic.id);
    return row ? [{ topic, row }] : [];
  });
}
export function splitHandbookGroups<T extends { entries: { hidden: boolean }[] }>(groups: T[]) {
  const filter = (hidden: boolean) => groups
    .map(g => ({ ...g, entries: g.entries.filter(e => e.hidden === hidden) as T["entries"] }))
    .filter(g => g.entries.length > 0);
  return { visible: filter(false), hidden: filter(true) };
}
export function canDeleteAward(role: string) { return role === "admin"; }

export function newBadgeDuration(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(REFERENCE_NEW_MS, value)) : 0;
}

export function groupHandbookPositions(rows: HandbookPosition[]) {
  const groups = new Map<number, { id: number; title: string; positions: HandbookPosition[] }>();
  for (const row of rows) {
    if (!groups.has(row.unit_id)) groups.set(row.unit_id, { id: row.unit_id, title: row.unit_name, positions: [] });
    groups.get(row.unit_id)!.positions.push(row);
  }
  return [...groups.values()];
}

export function awardImageExtension(type: string): string | undefined {
  switch (type) {
    case "image/jpeg": return "jpg";
    case "image/png": return "png";
    case "image/webp": return "webp";
  }
}
