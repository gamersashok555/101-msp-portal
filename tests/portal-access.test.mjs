import test from "node:test";
import assert from "node:assert/strict";
import { verifyPortalAccess } from "../lib/portalAccess.ts";

const profile = (role = "instructor", is_blocked = false) => ({ full_name: "Test", role, is_blocked });
const ok = data => ({ data, error: null });
const fail = code => ({ data: null, error: { code } });

test("profile and membership are started together, and both must resolve", async () => {
  let profileResolve, memberResolve, settled = false;
  const started = [];
  const result = verifyPortalAccess(
    () => { started.push("profile"); return new Promise(r => profileResolve = r); },
    () => { started.push("membership"); return new Promise(r => memberResolve = r); },
  ).then(value => { settled = true; return value; });
  assert.deepEqual(started, ["profile", "membership"]);
  profileResolve(ok(profile()));
  await Promise.resolve();
  assert.equal(settled, false);
  memberResolve(ok(true));
  assert.equal((await result).kind, "allowed");
});
test("all permitted roles still require active membership", async () => {
  for (const role of ["admin", "officer", "instructor"]) {
    assert.equal((await verifyPortalAccess(() => Promise.resolve(ok(profile(role))), () => Promise.resolve(ok(true)))).kind, "allowed");
    assert.equal((await verifyPortalAccess(() => Promise.resolve(ok(profile(role))), () => Promise.resolve(ok(false)))).kind, "denied");
  }
});
test("missing, blocked, forbidden and unsupported profiles are denied", async () => {
  for (const result of [ok(null), ok(profile("admin", true)), fail("42501"), ok(profile("soldier"))]) {
    assert.equal((await verifyPortalAccess(() => Promise.resolve(result), () => Promise.resolve(ok(true)))).kind, "denied");
  }
});
test("network or malformed membership response cannot grant access", async () => {
  for (const membership of [fail("503"), ok(null), ok("true")]) {
    await assert.rejects(verifyPortalAccess(() => Promise.resolve(ok(profile())), () => Promise.resolve(membership)));
  }
  await assert.rejects(verifyPortalAccess(() => Promise.resolve(fail("503")), () => Promise.resolve(ok(true))));
});
