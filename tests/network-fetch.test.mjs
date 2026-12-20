import test from "node:test";
import assert from "node:assert/strict";
import { createReadTimeoutFetch } from "../lib/networkFetch.ts";

test("GET timeout cancels a stalled read", async () => {
  const request = (_, init) => new Promise((_, reject) => {
    init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
  });
  const keepAlive = setInterval(() => {}, 100);
  try {
    await assert.rejects(createReadTimeoutFetch(15, request)("https://example.test"), { name: "TimeoutError" });
  } finally { clearInterval(keepAlive); }
});
test("caller cancellation is preserved", async () => {
  const controller = new AbortController();
  const request = (_, init) => new Promise((_, reject) => {
    init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
  });
  const result = createReadTimeoutFetch(1000, request)("https://example.test", { signal: controller.signal });
  controller.abort();
  await assert.rejects(result, { name: "AbortError" });
});
test("writes and their options pass through unchanged, exactly once", async () => {
  let calls = 0;
  const init = { method: "POST", body: "payload" };
  const request = async (_, options) => {
    calls++;
    assert.equal(options, init);
    return new Response("ok");
  };
  await createReadTimeoutFetch(1, request)("https://example.test", init);
  assert.equal(calls, 1);
});
test("successful read preserves headers and response", async () => {
  const response = new Response("ok");
  const headers = { Authorization: "Bearer mock-token" };
  const request = async (_, init) => {
    assert.equal(init.headers, headers);
    return response;
  };
  assert.equal(await createReadTimeoutFetch(1000, request)("https://example.test", { headers }), response);
});
