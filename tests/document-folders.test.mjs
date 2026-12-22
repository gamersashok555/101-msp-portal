import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { visibleDocumentFolders, permittedDocumentFolders, canManageFolders, isDocumentFolderVisible, documentFolders } from "../lib/documentFolders.ts";

test("only admins hide and restore catalogue folders", () => {
  for (const role of ["", "visitor", "soldier", "instructor", "officer", "admin"]) assert.equal(canManageFolders(role), role === "admin");
});
test("hidden folder visibility respects role limits and does not change original categories", () => {
  for (const [section, folders] of Object.entries(documentFolders)) {
    const category = folders[0].name;
    for (const role of ["", "instructor", "officer", "admin"]) {
      assert.equal(isDocumentFolderVisible(section, role, [category], category), false);
      assert.equal(isDocumentFolderVisible(section, role, [], category), true);
    }
    assert.equal(visibleDocumentFolders(section, "admin", []).length, folders.length);
    assert.deepEqual(visibleDocumentFolders(section, "admin", null), []);
  }
  assert.ok(!permittedDocumentFolders("service", "").some(f => f.name === "Штабная документация"));
  assert.ok(!permittedDocumentFolders("service", "instructor").some(f => f.name === "Штабная документация"));
  assert.ok(permittedDocumentFolders("service", "officer").some(f => f.name === "Штабная документация"));
  assert.ok(!permittedDocumentFolders("training", "").some(f => f.name === "Методические материалы"));
  assert.ok(permittedDocumentFolders("training", "instructor").some(f => f.name === "Методические материалы"));
});
test("scope isolates identical folder names", () => {
  assert.equal(isDocumentFolderVisible("service", "", ["Прочее"], "Прочее"), false);
  assert.equal(isDocumentFolderVisible("training", "", [], "Прочее"), true);
  assert.equal(isDocumentFolderVisible("normative", "", [], "Прочее"), true);
});
test("database migration changes only visibility flags and checks real admin identity", () => {
  const sql = readFileSync(new URL("../supabase/manual/05-document-folder-visibility.sql", import.meta.url), "utf8");
  assert.match(sql, /primary key \(section, category\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /grant select on public\.portal_hidden_document_folders to anon, authenticated/);
  assert.match(sql, /p\.id = auth\.uid\(\) and p\.role = 'admin' and not coalesce\(p\.is_blocked, false\)/);
  assert.match(sql, /public\.is_regiment_member\(\)/);
  assert.match(sql, /delete from public\.portal_hidden_document_folders/);
  assert.doesNotMatch(sql, /(?:delete from|update|alter table|drop table)\s+(?:public\.(?:service_documents|normative_documents|training_materials)|storage\.)/i);
  for (const folders of Object.values(documentFolders)) {
    for (const folder of folders) assert.ok(sql.includes("'" + folder.name + "'"));
  }
});
