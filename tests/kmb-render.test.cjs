/* Local render regression tests; no Supabase connection or real account required. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

process.env.KMB_ENABLED = "false";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-render-only";
const root = path.resolve(__dirname, "..");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return originalResolve.call(this, request.startsWith("@/") ? path.join(root, request.slice(2)) : request, ...rest);
};
for (const ext of [".ts", ".tsx"]) {
  Module._extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 }
  }).outputText, filename);
}
Module._extensions[".css"] = (module) => { module.exports = {}; };
const component = (name) => require(path.join(root, "components", name)).default;
const render = (name, props = {}) => renderToStaticMarkup(React.createElement(component(name), props));

test("visitor sees independent instructor registry and training materials, not KMB", () => {
  const html = render("PublicSections", {section:"Учебная часть", role:""});
  assert.match(html, /Инструкторский состав/);
  assert.match(html, /Учебные материалы/);
  assert.doesNotMatch(html, /КМБ|Реестр курсантов/);
});
for (const role of ["instructor", "officer", "admin"]) {
  test(role + " cannot open KMB from training or a stale notification target", () => {
    for (const tab of ["applications", "cadets", "sessions", undefined]) {
      const html = render("Training", {role, initialTarget: tab ? {tab, id:"old-id"} : undefined});
      assert.match(html, /Инструкторский состав/);
      assert.match(html, /Учебные материалы/);
      assert.doesNotMatch(html, /КМБ|Реестр курсантов/);
    }
  });
}
test("even direct mounting of disconnected KMB components does not render them", () => {
  for (const name of ["kmb/PublicKmbApplication", "kmb/KmbApplications", "kmb/KmbCadets", "kmb/KmbSessions", "Cadets", "Attestation", "Graduation", "TrainingJournal", "InstructorCard"]) {
    assert.equal(render(name, {role:"admin"}), "", name);
  }
});
test("admin data management still shows ordinary categories but no KMB categories", () => {
  const html = render("CategoryDeletion", {role:"admin"});
  assert.match(html, /Личный состав/);
  assert.match(html, /Нормативные документы/);
  assert.match(html, /Учебные материалы/);
  assert.doesNotMatch(html, /КМБ|курсанты|курсантов|Аттестация/);
});

test("training folders are public except methodological materials; only instructors see emphasis", () => {
  for (const role of ["", "visitor", "soldier", "instructor", "officer", "admin"]) {
    const shell = render("TrainingMaterials", {role});
    assert.match(shell, /Загрузка папок/);
    const html = render("DocumentFolderList", {section:"training", role, visibility:{hidden:[],error:"",notice:"",pending:null}, onOpen:()=>{}});
    for (const name of ["Регламент обучения", "Лекционные материалы", "Тактико-технические характеристики", "Подготовка к аттестации", "Прочее"]) {
      assert.ok(html.includes(name), `${role || "guest"}: ${name}`);
    }
    const staff = ["instructor", "officer", "admin"].includes(role);
    assert.equal(html.includes("Методические материалы"), staff, role);
    assert.equal(html.includes("training-folder-priority"), role === "instructor", role);
    assert.equal(html.includes("Рекомендовано к ознакомлению"), role === "instructor", role);
    assert.equal((html.match(/class="normative-folder(?: training-folder-priority)?"/g) || []).length, staff ? 6 : 5, role);
    assert.doesNotMatch(html, /Порядок проведения КМБ/);
  }
});
test("database freeze does not remove grants or Storage access for materials", () => {
  const sql = fs.readFileSync(path.join(root,"supabase/manual/01-disable-kmb.sql"),"utf8");
  assert.doesNotMatch(sql, /'training_materials'|'training_subjects'|'training-materials'/);
  assert.match(sql, /'kmb-evidence'/);
});

test("personnel gaming status is rendered only for staff roles", () => {
  for (const role of ["", "visitor", "instructor", "officer", "admin"]) {
    const html = render("Personnel", {role});
    const staff = ["instructor", "officer", "admin"].includes(role);
    assert.equal(html.includes("Игровой статус"), staff, role);
    assert.equal(html.includes("На RP-сервере:"), staff, role);
    assert.equal(html.includes("Обновить статусы"), staff, role);
  }
});


test("hidden folders disappear for ordinary users and only admin can restore", () => {
  for (const [section, folder] of [["service","Форма одежды"],["normative","Уставы"],["training","Лекционные материалы"]]) {
    const visibility = {hidden:[folder],error:"",notice:"",pending:null};
    for (const role of ["","instructor","officer","admin"]) {
      const html = render("DocumentFolderList",{section,role,visibility,onOpen:()=>{}});
      assert.equal(html.includes("Скрытые папки"),role==="admin");
      assert.equal(html.includes("Восстановить папку «"+folder+"»"),role==="admin");
      assert.equal(html.includes('aria-label="Скрыть папку «'+folder+'»"'),false);
      if(role!=="admin")assert.ok(!html.includes(folder));
    }
    const restored=render("DocumentFolderList",{section,role:"",visibility:{...visibility,hidden:[]},onOpen:()=>{}});
    assert.ok(restored.includes(folder));
  }
});

test("folder setting is required before displaying any catalogue", () => {
  for (const name of ["ServiceDocuments","NormativeDocuments","TrainingMaterials"]) {
    const html=render(name,{role:"admin"});
    assert.match(html,/Загрузка папок/);
    assert.doesNotMatch(html,/class="normative-folder(?: |")/);
    assert.doesNotMatch(html,/Скрыть папку/);
  }
});
