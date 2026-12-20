const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const path = require("node:path");
const Module = require("node:module");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith(".") && !path.extname(request)) {
    const file = path.resolve(path.dirname(rest[0].filename), request + ".ts");
    if (fs.existsSync(file)) return resolve.call(this, file, ...rest);
  }
  return resolve.call(this, request, ...rest);
};
Module._extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, filename);

const { createSupabaseTransport } = require("../lib/supabaseTransport.ts");
const { proxySupabaseRequest } = require("../lib/supabaseProxyServer.ts");
const upstream = "https://db.example.test";
const origin = "https://portal.example.test";
const config = { enabled: true, upstream, publicKey: "public-test" };
const mockHeaders = { apikey: config.publicKey, Authorization: "Bearer mock-session" };

test("client routes only our SDK data, auth and signing requests to same origin", async () => {
  const calls = [];
  const f = createSupabaseTransport(upstream, true, () => origin, async (input, init) => {
    calls.push([String(input), init]);
    return new Response("ok");
  });
  const opts = { method: "POST", headers: mockHeaders, body: "{}" };
  await f(upstream + "/rest/v1/rpc/is_regiment_member", opts);
  assert.equal(calls[0][0], origin + "/api/supabase/rest/v1/rpc/is_regiment_member");
  assert.equal(calls[0][1].headers, mockHeaders);
  assert.equal(calls[0][1].body, "{}");
  assert.equal(calls[0][1].credentials, "omit");
  await f(upstream + "/auth/v1/token?grant_type=refresh_token", opts);
  assert.equal(calls[1][0], origin + "/api/supabase/auth/v1/token?grant_type=refresh_token");
  await f(upstream + "/storage/v1/object/sign/avatars/test", opts);
  assert.equal(calls[2][0], origin + "/api/supabase/storage/v1/object/sign/avatars/test");
  for (const direct of [upstream+"/storage/v1/object/upload", upstream+"/auth/v1/authorize", "https://other.example.test/rest/v1/profiles"]) {
    await f(direct);
    assert.equal(calls.at(-1)[0], direct);
  }
});

test("disabled or server-side transport stays direct", async () => {
  const input = upstream + "/rest/v1/profiles";
  for (const [enabled, browser] of [[false, () => origin], [true, () => undefined]]) {
    const f = createSupabaseTransport(upstream, enabled, browser, async (received) => {
      assert.equal(received, input);
      return new Response("ok");
    });
    await f(input);
  }
});

test("gateway preserves session, query, method, body, RLS status and range; never caches or forwards cookies", async () => {
  const req = new Request(origin + "/api/supabase/rest/v1/rpc/is_regiment_member?select=foo", {
    method: "POST", body: "{}", headers: {...mockHeaders, Cookie:"portal=secret", Prefer:"return=representation", "Content-Type":"application/json"}
  });
  const result = await proxySupabaseRequest(req, config, async (url, init) => {
    assert.equal(String(url), upstream + "/rest/v1/rpc/is_regiment_member?select=foo");
    assert.equal(init.method, "POST");
    assert.equal(init.headers.get("Authorization"), mockHeaders.Authorization);
    assert.equal(init.headers.get("apikey"), config.publicKey);
    assert.equal(init.headers.get("prefer"), "return=representation");
    assert.equal(init.headers.get("cookie"), null);
    assert.equal(init.redirect, "manual");
    assert.equal(init.cache, "no-store");
    assert.equal(await new Response(init.body).text(), "{}");
    return new Response('{"message":"denied"}', {status:403, headers: {"Content-Type":"application/json", "Content-Range":"0-0/1", "Set-Cookie":"bad=1"}});
  });
  assert.equal(result.status, 403);
  assert.equal(await result.text(), '{"message":"denied"}');
  assert.match(result.headers.get("cache-control"), /no-store/);
  assert.equal(result.headers.get("content-range"), "0-0/1");
  assert.equal(result.headers.get("set-cookie"), null);
});

test("gateway rejects unapproved paths, keys, cross-site calls and disabled route", async () => {
  const never = () => { throw new Error("must not reach upstream"); };
  for (const pathname of ["/admin", "/auth/v1/admin/users", "/storage/v1/object/upload", "/rest/v1/../../auth/v1/admin/users"]) {
    assert.equal((await proxySupabaseRequest(new Request(origin+"/api/supabase"+pathname,{headers:mockHeaders}), config, never)).status,404);
  }
  assert.equal((await proxySupabaseRequest(new Request(origin+"/api/supabase/rest/v1/profiles"), config, never)).status,401);
  assert.equal((await proxySupabaseRequest(new Request(origin+"/api/supabase/rest/v1/profiles",{headers:{...mockHeaders,"sec-fetch-site":"cross-site"}}), config, never)).status,403);
  assert.equal((await proxySupabaseRequest(new Request(origin+"/api/supabase/rest/v1/profiles",{headers:mockHeaders}), {...config,enabled:false}, never)).status,404);
});

test("credential-bearing requests never follow a redirect or retry a mutation", async () => {
  const req = () => new Request(origin+"/api/supabase/rest/v1/profiles",{method:"POST",headers:mockHeaders,body:"{}"});
  let calls = 0;
  const redirect = await proxySupabaseRequest(req(), config, async () => {
    calls++;
    return Response.redirect("https://other.example.test/",302);
  });
  assert.equal(redirect.status,502);
  assert.equal(redirect.headers.get("location"),null);
  const failure = await proxySupabaseRequest(req(), config, async () => {calls++;throw new Error("network");});
  assert.equal(failure.status,502);
  assert.equal(calls,2);
});

test("installed Supabase SDK uses same-origin gateway for reads, RPCs and storage signing", async () => {
  const {createClient} = require("@supabase/supabase-js");
  const calls = [];
  const f = createSupabaseTransport(upstream, true, () => origin, async (input, init) => {
    const req = new Request(input, init);
    assert.equal(new URL(req.url).origin, origin);
    return proxySupabaseRequest(req, config, async (url, opts) => {
      const pathname = url.pathname;
      calls.push([pathname, opts.method]);
      assert.equal(opts.headers.get("apikey"), config.publicKey);
      assert.equal(opts.headers.get("authorization"), "Bearer user-session");
      if (pathname === "/rest/v1/profiles") return Response.json([{role:"instructor"}]);
      if (pathname === "/rest/v1/rpc/is_regiment_member") return Response.json(true);
      if (pathname.startsWith("/storage/v1/object/sign/")) return Response.json({signedURL:"/object/sign/avatars/demo?token=dummy"});
      throw new Error("unexpected SDK call");
    });
  });
  const client = createClient(upstream,config.publicKey,{global:{fetch:f},accessToken: async () => "user-session"});
  const result = await client.from("profiles").select("role");
  assert.deepEqual(result.data,[{role:"instructor"}]);
  assert.equal((await client.rpc("is_regiment_member")).data,true);
  const avatar = await client.storage.from("avatars").createSignedUrl("demo",300);
  assert.equal(avatar.error,null);
  assert.equal(new URL(avatar.data.signedUrl).origin,upstream);
  assert.deepEqual(calls,[["/rest/v1/profiles","GET"],["/rest/v1/rpc/is_regiment_member","POST"],["/storage/v1/object/sign/avatars/demo","POST"]]);
});

test("installed Auth SDK keeps the original user bearer token via gateway", async () => {
  const {createClient} = require("@supabase/supabase-js");
  const f = createSupabaseTransport(upstream, true, () => origin, async (input, init) => {
    const req = new Request(input, init);
    assert.equal(new URL(req.url).pathname, "/api/supabase/auth/v1/user");
    return proxySupabaseRequest(req, config, async (url, opts) => {
      assert.equal(url.pathname, "/auth/v1/user");
      assert.equal(opts.headers.get("authorization"), "Bearer user-session");
      assert.equal(opts.headers.get("apikey"), config.publicKey);
      return Response.json({id:"test-user",aud:"authenticated"});
    });
  });
  const client = createClient(upstream,config.publicKey,{global:{fetch:f},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const result = await client.auth.getUser("user-session");
  assert.equal(result.error,null);
  assert.equal(result.data.user.id,"test-user");
});
