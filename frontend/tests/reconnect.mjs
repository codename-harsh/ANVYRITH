import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const worker = readFileSync(
  new URL("../public/reconnect.js", import.meta.url),
  "utf8",
);
const origin = "https://anvyrith.test";
function harness(fetch) {
  let route;
  runInNewContext(worker, {
    self: {
      location: { origin },
      addEventListener: (name, fn) => {
        if (name === "fetch") route = fn;
      },
    },
    URL,
    Response,
    AbortSignal,
    AbortController,
    fetch,
    setTimeout: (fn, ms) => {
      if (ms < 1000) fn();
    },
    clearTimeout() {},
  });
  return (path, opts = {}) => {
    let response;
    const request = {
      url: new URL(path, origin).href,
      mode: "navigate",
      headers: new Headers(),
      signal: new AbortController().signal,
      method: "GET",
      ...opts,
    };
    route({
      request,
      respondWith: (r) => {
        response = r;
      },
    });
    return response;
  };
}
test("retry a transport failure once and preserve the requested page", async () => {
  let count = 0;
  const serve = harness(async (req) => {
    if (!count++) throw Error("connection lost");
    return new Response(req.url);
  });
  const res = await serve("/docs?example=yes");
  assert.equal(await res.text(), origin + "/docs?example=yes");
  assert.equal(count, 2);
});
test("show a private reconnect page without embedding request data", async () => {
  let count = 0;
  const serve = harness(async () => {
    count++;
    throw Error("timeout");
  });
  const res = await serve("/chat?doc=private-id");
  assert.equal(res.status, 503);
  assert.equal(count, 2);
  assert.match(res.headers.get("cache-control"), /no-store/);
  assert.doesNotMatch(await res.text(), /private-id/);
  await assert.rejects(
    serve("/chat", { mode: "cors", headers: new Headers({ RSC: "1" }) }),
  );
});
test("do not retry HTTP errors, intercept API requests, or submit a mutation", async () => {
  let count = 0;
  const serve = harness(async () => {
    count++;
    return new Response(null, { status: 429 });
  });
  assert.equal((await serve("/discover")).status, 429);
  assert.equal(serve("/api/account?action=signed"), undefined);
  assert.equal(serve("/api/workspace"), undefined);
  assert.equal(serve("/chat", { method: "POST" }), undefined);
  assert.equal(serve("https://example.test/"), undefined);
  assert.equal(count, 1);
});
