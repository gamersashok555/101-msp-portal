const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const root = path.resolve(__dirname, "..");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return originalResolve.call(this, request.startsWith("@/") ? path.join(root, request.slice(2)) : request, ...rest);
};
Module._extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, filename);

const { classifySteamPlayer, parseSteamId, RP_SERVER } = require("../lib/steam-presence");
const steamId = "76561198000000000";
const personnelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
test("valid numeric Steam64 and profile URL; rejects invalid and unsafe input", () => {
  assert.equal(parseSteamId(steamId), steamId);
  assert.equal(parseSteamId("https://steamcommunity.com/profiles/" + steamId + "/"), steamId);
  for (const bad of [123, "", "12345678901234567", "https://evil.example/profiles/" + steamId, "https://steamcommunity.com/id/name", steamId + "0"]) assert.equal(parseSteamId(bad), null);
});
test("only exact GMod server address confirms presence", () => {
  assert.equal(classifySteamPlayer({gameid:"4000",gameserverip:RP_SERVER}), "server");
  assert.equal(classifySteamPlayer({gameid:"4000",gameserverip:"193.164.16.98:27015"}), "gmod");
  assert.equal(classifySteamPlayer({gameid:"4000"}), "gmod");
  assert.equal(classifySteamPlayer({gameid:"730",gameserverip:RP_SERVER, communityvisibilitystate:3,personastate:1}), "steam");
});
test("private, missing and malformed presence are never interpreted as offline", () => {
  for (const player of [undefined, {}, {communityvisibilitystate:1, personastate:0}, {communityvisibilitystate:3}]) assert.equal(classifySteamPlayer(player),"unknown");
  assert.equal(classifySteamPlayer({communityvisibilitystate:3,personastate:0}),"offline");
  assert.equal(classifySteamPlayer({communityvisibilitystate:3,personastate:1}),"steam");
});

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "local-service";
process.env.STEAM_API_KEY = "local-steam";

let role = "instructor", active = true, userValid = true, targetVisible = true, dbRead = false, writes = 0, fetches = 0, linked = true, duplicate = false;
function queryForAuth() {
  return {
    select() { return this; }, order() { return this; }, eq() { return this; },
    async range() { return { data: targetVisible ? [{ id: personnelId }] : [], error: null }; },
    async maybeSingle() { return { data: targetVisible ? { id: personnelId } : null, error:null }; }
  };
}
function createClient(url, key) {
  if (key === "local-service") return {
    from(table) {
      assert.equal(table, "personnel_steam_accounts");
      return {
        select() { return this; },
        async in() { dbRead = true; return { data: linked ? [{ personnel_id:personnelId, steam_id64:steamId }] : [], error:null }; },
        async upsert() { writes++; return { error: duplicate ? {code:"23505"} : null }; },
        delete() { return this; },
        async eq() { writes++; return {error:null}; }
      };
    }
  };
  return {
    auth: { async getUser() { return { data: {user:userValid ? {id:"tester"} : null}, error:null }; } },
    async rpc(name) { return { data: name === "get_user_role" ? role : active, error:null }; },
    from(table) { assert.equal(table, "personnel"); return queryForAuth(); }
  };
}
const originalLoad = Module._load;
Module._load = function(request, ...args) {
  if (request === "@supabase/supabase-js") return { createClient };
  return originalLoad.call(this, request, ...args);
};
const route = require("../app/api/personnel/steam/route");
Module._load = originalLoad;
const actualFetch = global.fetch;
global.fetch = async (url) => {
  fetches++;
  assert.equal(url.host, "api.steampowered.com");
  assert.equal(url.searchParams.get("steamids"), steamId);
  return new Response(JSON.stringify({response:{players:[{steamid:steamId,gameid:"4000",gameserverip:RP_SERVER}]}}));
};
const request = (method = "GET", body, token = true) => new Request("https://example.com/api/personnel/steam", {
  method, headers: token ? {authorization:"Bearer test", "content-type":"application/json"} : {},
  ...(body ? {body:JSON.stringify(body)} : {})
});
test("API rejects guests, invalid sessions, non-staff and blocked accounts before reading protected links", async () => {
  assert.equal((await route.GET(request("GET", undefined, false))).status,401);
  userValid = false;
  assert.equal((await route.GET(request())).status,401);
  userValid = true;
  role = "visitor";
  assert.equal((await route.GET(request())).status,403);
  role = "instructor"; active = false;
  assert.equal((await route.GET(request())).status,403);
  active = true;
  assert.equal(dbRead,false);
});
test("staff gets status; instructor cannot read SteamID or write; officer/admin can manage; responses no-store", async () => {
  const result = await route.GET(request());
  assert.equal(result.status,200);
  assert.match(result.headers.get("cache-control"), /no-store/);
  assert.deepEqual((await result.json()).statuses,[{personnelId,status:"server"}]);
  const body = { personnelId, steamId64:steamId };
  assert.equal((await route.PUT(request("PUT",body))).status,403);
  assert.equal(writes,0);
  role = "officer";
  const manager = await route.GET(request());
  assert.equal((await manager.json()).statuses[0].steamId64,steamId);
  assert.equal(fetches,1);
  assert.equal((await route.PUT(request("PUT",body))).status,200);
  duplicate = true;
  assert.equal((await route.PUT(request("PUT",body))).status,409);
  duplicate = false;
  role = "admin";
  assert.equal((await route.PUT(request("PUT",{personnelId,steamId64:""}))).status,200);
  assert.equal(writes,3);
  assert.equal((await route.PUT(request("PUT",{personnelId,steamId64:"bad"}))).status,400);
  targetVisible = false;
  assert.equal((await route.PUT(request("PUT",body))).status,404);
  assert.deepEqual((await (await route.GET(request())).json()).statuses,[]);
  targetVisible = true;
});
test("no linked accounts need no Steam request; missing key gives unknown, never fake offline", async () => {
  linked = false;
  assert.deepEqual((await (await route.GET(request())).json()).statuses,[]);
  assert.equal(fetches,1);
  linked = true;
  delete process.env.STEAM_API_KEY;
  const body = await (await route.GET(request())).json();
  assert.equal(body.statuses[0].status,"unknown");
  assert.match(body.warning,/не настроен/);
});
test.after(() => { global.fetch = actualFetch; });
