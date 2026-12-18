import test from "node:test";
import assert from "node:assert/strict";
import { KMB_ENABLED, isKmbDataCategory, isKmbNotice, KMB_TRAINING_TABS } from "../lib/features.ts";
test("KMB is disabled unless explicitly enabled", () => {
  assert.equal(KMB_ENABLED, process.env.KMB_ENABLED === "true");
});
test("KMB categories and old workflow tabs are consistently identified", () => {
  for (const id of ["applications","cadets","archive","exams","graduated","training","training_enrollments","kmb_sessions"]) {
    assert.equal(isKmbDataCategory(id), true, id);
  }
  for (const id of ["personnel","service_documents","normative_documents","notifications","documents","materials","training_materials","training_subjects"]) {
    assert.equal(isKmbDataCategory(id), false, id);
  }
  for (const id of ["applications","cadets","sessions"]) assert.ok(KMB_TRAINING_TABS.has(id));
  assert.equal(KMB_TRAINING_TABS.has("instructors"), false);
  assert.equal(KMB_TRAINING_TABS.has("materials"), false);
});
test("hide KMB notices without losing ordinary notification categories", () => {
  assert.ok(isKmbNotice({category:"training",entity_type:"kmb_session"}));
  assert.ok(isKmbNotice({category:"training",entity_type:"training_lesson"}));
  assert.ok(isKmbNotice({category:"training",title:"Заявка на КМБ"}));
  assert.equal(isKmbNotice({category:"training",entity_type:"training_material",title:"Добавлен документ"}),false);
  assert.equal(isKmbNotice({category:"training",title:"Добавлены учебные материалы"}),false);
  assert.equal(isKmbNotice({category:"materials", title:"Новый документ"}),false);
  assert.ok(isKmbNotice({category:"system",title:"Заявка на КМБ"}));
  assert.ok(isKmbNotice({category:"system",message:"Назначение курсанта"}));
  assert.ok(isKmbNotice({category:"system",message:"Окончание курса молодого бойца"}));
  assert.equal(isKmbNotice({category:"system",title:"Системное сообщение"}), false);
  assert.equal(isKmbNotice({category:"account",title:"Новый аккаунт"}), false);
});
