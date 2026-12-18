// Next config exposes only this non-secret, build-time flag to client and server.
export const KMB_ENABLED = process.env.KMB_ENABLED === "true";

export const KMB_TRAINING_TABS = new Set(["applications", "cadets", "sessions", "materials"]);
export const KMB_DATA_CATEGORIES = new Set([
  "applications", "cadets", "archive", "exams", "attestation", "graduated", "graduations", "materials", "sessions",
  "training", "training_enrollments", "training_progress", "training_lessons",
  "training_lesson_participants", "training_lesson_evidence", "training_materials", "training_subjects", "public_attestation_registry",
  "order_training_enrollments", "order_graduations",
]);

export function isKmbDataCategory(category: unknown): boolean {
  const name = String(category ?? "").toLowerCase();
  return name === "kmb" || name.startsWith("kmb_") || KMB_DATA_CATEGORIES.has(name);
}

export function isKmbNotice(notice: {
  category?: string | null; entity_type?: string | null; title?: string | null; message?: string | null;
}): boolean {
  return (
    notice.category === "training" || isKmbDataCategory(notice.category) ||
    /^(kmb(?:_|$)|cadet(?:_|$)|training_(?:enrollment|exam|lesson|progress|material)|graduation|attestation)/i.test(notice.entity_type ?? "") ||
    /кмб|курс[а-яё]* молодого бойца|курсант[а-яё]*/iu.test((notice.title ?? "") + " " + (notice.message ?? ""))
  );
}
