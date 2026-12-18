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

test("visitor sees independent instructor registry, not KMB or training material tiles", () => {
  const html = render("PublicSections", {section:"Учебная часть", role:""});
  assert.match(html, /Инструкторский состав/);
  assert.doesNotMatch(html, /КМБ|Реестр курсантов|Учебные материалы/);
});
for (const role of ["instructor", "officer", "admin"]) {
  test(role + " cannot open KMB from training or a stale notification target", () => {
    for (const tab of ["applications", "cadets", "sessions", undefined]) {
      const html = render("Training", {role, initialTarget: tab ? {tab, id:"old-id"} : undefined});
      assert.match(html, /Инструкторский состав/);
      assert.doesNotMatch(html, /КМБ|Реестр курсантов|Учебные материалы/);
    }
  });
}
test("even direct mounting of disconnected KMB components does not render them", () => {
  for (const name of ["kmb/PublicKmbApplication", "kmb/KmbApplications", "kmb/KmbCadets", "kmb/KmbSessions", "TrainingMaterials", "Cadets", "Attestation", "Graduation", "TrainingJournal", "InstructorCard"]) {
    assert.equal(render(name, {role:"admin"}), "", name);
  }
});
test("admin data management still shows ordinary categories but no KMB categories", () => {
  const html = render("CategoryDeletion", {role:"admin"});
  assert.match(html, /Личный состав/);
  assert.match(html, /Нормативные документы/);
  assert.doesNotMatch(html, /КМБ|курсанты|курсантов|Аттестация|Учебные материалы/);
});
