import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const worker = readFileSync(
  new URL("../public/reconnect.js", import.meta.url),
  "utf8",
);
const testOrigin = "https://anvyrith.test";
function harness(fetch, timers = {}, origin = testOrigin) {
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
    ...timers,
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
test("bookmarks load directly even after a cached permanent redirect", async () => {
  for (const origin of [
    "https://anvyrith.vercel.app",
    "https://anvyrith.dpdns.org",
  ]) {
    const serve = harness(
      async (request, init) => {
        assert.equal(init.cache, "reload");
        return new Response(request.url);
      },
      {},
      origin,
    );
    for (const path of [
      "/",
      "/docs",
      "/history",
      "/chat",
      "/upload",
      "/discover",
      "/privacy",
      "/eval",
      "/chat?doc=abc",
    ]) {
      const response = await serve(path);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("location"), null);
      assert.equal(await response.text(), origin + path);
    }
    assert.equal(serve("/api/account?action=signed"), undefined);
    assert.equal(serve("/?code=private"), undefined);
  }
});
test("retry a transport failure once and preserve the requested page", async () => {
  let count = 0;
  const serve = harness(async (req) => {
    if (!count++) throw Error("connection lost");
    return new Response(req.url);
  });
  const res = await serve("/docs?example=yes");
  assert.equal(await res.text(), testOrigin + "/docs?example=yes");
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

test("bound slow handshakes and retry once with a fresh signal", async () => {
  const timers = new Map(),
    deadlines = [],
    signals = [];
  const serve = harness(
    async (_, { signal }) => {
      signals.push(signal);
      if (signals.length === 2) return new Response("restored");
      return new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        }),
      );
    },
    {
      setTimeout(fn, ms) {
        deadlines.push(ms);
        timers.set(ms, fn);
        if (ms < 1000) fn();
        return ms;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
    },
  );
  const pending = serve("/history");
  timers.get(4500)();
  assert.equal(await (await pending).text(), "restored");
  assert.deepEqual(deadlines, [4500, 300, 7000]);
  assert.equal(signals[0].aborted, true);
  assert.equal(signals[1].aborted, false);
  assert.equal(timers.has(7000), false);
});

test("retry transient gateway failures without ignoring Retry-After", async () => {
  for (const code of [502, 503, 504]) {
    let count = 0;
    const serve = harness(async () =>
      ++count === 1 ? new Response(null, { status: code }) : new Response("ok"),
    );
    assert.equal(await (await serve("/docs")).text(), "ok");
    assert.equal(count, 2);
  }
  let count = 0;
  const backoff = harness(async () => {
    count++;
    return new Response(null, {
      status: 503,
      headers: { "retry-after": "75" },
    });
  });
  assert.equal((await backoff("/")).headers.get("retry-after"), "75");
  assert.equal(count, 1);
});

test("retry static bundles without replacing non-HTML data with a document", async () => {
  let count = 0;
  const serve = harness(async () => {
    count++;
    return new Response(null, { status: 504 });
  });
  const opts = { mode: "cors", destination: "script" };
  const asset = await serve("/_next/static/chunks/home.js", opts);
  assert.equal(asset.status, 504);
  assert.equal(count, 2);
  assert.equal(serve("/other.js", opts), undefined);
  assert.equal(serve("/api/study", opts), undefined);
  assert.equal(serve("/?code=example"), undefined);
  assert.equal(serve("/?account=connected"), undefined);
  assert.equal(serve("/api/account?action=google"), undefined);
  assert.equal(serve("/api/study", { method: "POST" }), undefined);
  assert.equal(serve("/chat", { method: "HEAD" }), undefined);
  assert.equal(count, 2);
});

test("do not restart a cancelled navigation", async () => {
  const controller = new AbortController();
  let count = 0;
  const serve = harness(async () => {
    count++;
    controller.abort();
    throw controller.signal.reason;
  });
  await assert.rejects(serve("/docs", { signal: controller.signal }), {
    name: "AbortError",
  });
  assert.equal(count, 1);
});
