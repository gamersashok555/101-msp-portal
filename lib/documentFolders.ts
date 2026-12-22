export const methodologicalCategory = "Методические материалы";

export const documentFolders = {
  service: [
    { name: "Организационно-штатная структура", description: "Структура полка и штатные должности." },
    { name: "Форма одежды", description: "Установленные образцы формы одежды." },
    { name: "Картографические материалы", description: "Игровые карты и схемы." },
    { name: "Штабная документация", description: "Внутренние регламенты, планы и графики." },
    { name: "Прочее", description: "Дополнительные служебные материалы." },
  ],
  normative: [
    { name: "Уставы" }, { name: "Кодексы" }, { name: "Прочее" },
  ],
  training: [
    { name: "Регламент обучения", description: "Порядок организации обучения." },
    { name: "Лекционные материалы", description: "Теория учебных дисциплин." },
    { name: "Тактико-технические характеристики", description: "Справочные материалы по игровой технике." },
    { name: methodologicalCategory, description: "Материалы для преподавательского состава." },
    { name: "Подготовка к аттестации", description: "Вопросы и материалы для подготовки." },
    { name: "Прочее", description: "Дополнительные учебные материалы." },
  ],
} as const;

export type DocumentSection = keyof typeof documentFolders;
export type DocumentFolder = { name: string; description?: string };

export function canManageFolders(role: string) { return role === "admin"; }

export function permittedDocumentFolders(section: DocumentSection, role: string): DocumentFolder[] {
  return (documentFolders[section] as readonly DocumentFolder[]).filter(folder => {
    if (section === "service" && folder.name === "Штабная документация") return role === "officer" || role === "admin";
    if (section === "training" && folder.name === methodologicalCategory) return ["admin", "officer", "instructor"].includes(role);
    return true;
  });
}

export function visibleDocumentFolders(section: DocumentSection, role: string, hidden: readonly string[] | null): DocumentFolder[] {
  // Do not display an old/default catalogue before visibility settings arrive.
  if (hidden === null) return [];
  return permittedDocumentFolders(section, role).filter(folder => !hidden.includes(folder.name));
}

export function isDocumentFolderVisible(section: DocumentSection, role: string, hidden: readonly string[] | null, category: string) {
  return visibleDocumentFolders(section, role, hidden).some(folder => folder.name === category);
}
