// Next config exposes only this non-secret, build-time flag to client and server.
export const KMB_ENABLED = process.env.KMB_ENABLED === "true";

export const KMB_TRAINING_TABS = new Set(["applications", "cadets", "sessions"]);
export const KMB_DATA_CATEGORIES = new Set([
  "applications", "cadets", "archive", "exams", "attestation", "graduated", "graduations", "sessions",
  "training", "training_enrollments", "training_progress", "training_lessons",
  "training_lesson_participants", "training_lesson_evidence", "public_attestation_registry",
  "order_training_enrollments", "order_graduations",
]);

export function isKmbDataCategory(category: unknown): boolean {
  const name = String(category ?? "").toLowerCase();
  return name === "kmb" || name.startsWith("kmb_") || KMB_DATA_CATEGORIES.has(name);
}

export function isKmbNotice(notice: {
  category?: string | null; entity_type?: string | null; title?: string | null; message?: string | null;
}): boolean {
  const entity = notice.entity_type ?? "";
  const text = (notice.title ?? "") + " " + (notice.message ?? "");
  // Explicit KMB workflow references take precedence over a shared category.
  if (/^(kmb(?:_|$)|cadet(?:_|$)|training_(?:enrollment|exam|lesson|progress)|graduation|attestation)/i.test(entity) ||
      /кмб|курс[а-яё]* молодого бойца|курсант[а-яё]*/iu.test(text)) return true;
  // The study-material library is independent of KMB.
  if (/^(training_materials?|training_subjects?|materials?)(?:_|$)/i.test(entity) ||
      /^(training_materials?|training_subjects?|materials?)$/i.test(notice.category ?? "") ||
      /(?:учебн[а-яё]*|методическ[а-яё]*)\s+материал[а-яё]*/iu.test(text)) return false;
  return isKmbDataCategory(notice.category);
}
