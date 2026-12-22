// Run against a production build, e.g. node tests/browser/reconnect.mjs http://localhost:3000.
// Faults affect only this disposable Chromium context, never the server.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_CORE || "playwright-core",
);
const host = new URL(process.argv[2] || "http://127.0.0.1:3000").origin;
const browser = await chromium.launch({
  headless: true,
  channel: process.env.BROWSER_CHANNEL,
});
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const context = page.context();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const cold = await page.goto(host + "/docs", {
    waitUntil: "domcontentloaded",
  });
  assert.equal(cold.status(), 200);
  await page.waitForFunction(() =>
    navigator.serviceWorker.controller?.scriptURL.endsWith("/reconnect.js"),
  );
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0];
    return {
      dns: n.domainLookupEnd - n.domainLookupStart,
      connect: n.connectEnd - n.connectStart,
      firstByte: n.responseStart,
    };
  });
  console.log("First navigation (ms)", nav, await cold.serverAddr());

  let mode = "broken",
    gets = 0,
    probes = 0;
  const path = "/history?test=connection#recent";
  await context.route(
    (url) => url.origin === host && url.pathname === "/history",
    async (route) => {
      const req = route.request();
      if (req.method() === "HEAD") {
        probes++;
        assert.equal(req.url(), host + "/history");
        assert.ok(!req.headers().referer);
        if (probes === 1) return route.abort("timedout");
        return route.continue();
      }
      if (
        !req.serviceWorker() ||
        req.method() !== "GET" ||
        !req.url().includes("test=connection")
      )
        return route.continue();
      gets++;
      if (mode === "broken" && gets <= 2) return route.abort("timedout");
      if (mode === "gateway" && gets === 1)
        return route.fulfill({ status: 504 });
      if (mode === "slow" && gets === 1) {
        await new Promise((resolve) => setTimeout(resolve, 9000));
        return route.abort("timedout").catch(() => {});
      }
      return route.continue();
    },
  );
  const go = () =>
    page.goto(host + path, { waitUntil: "domcontentloaded", timeout: 23000 });
  const failed = await go();
  assert.equal(failed.status(), 503);
  await page.getByText("Connection interrupted.").waitFor();
  assert.equal(await page.evaluate(() => navigator.onLine), true);
  await page.locator(".history-index").waitFor({ timeout: 21000 });
  assert.equal(page.url(), host + path);
  assert.equal(probes, 2);
  assert.equal(gets, 3);
  await page.waitForFunction(() => !history.state?.avReconnecting);
  console.log("Online route failure recovered with backoff and original URL");
  for (mode of ["gateway", "slow"]) {
    gets = 0;
    const start = Date.now();
    const result = await page.reload({
      waitUntil: "domcontentloaded",
      timeout: 23000,
    });
    assert.equal(result.status(), 200);
    assert.equal(gets, 2);
    const elapsed = Date.now() - start;
    if (mode === "slow") assert.ok(elapsed >= 4500 && elapsed < 9000);
    console.log(mode, elapsed, "ms, one retry");
  }
  await context.unrouteAll({ behavior: "wait" });
  await context.setOffline(true);
  const offline = await page.goto(host + "/docs?test=offline", {
    waitUntil: "domcontentloaded",
  });
  assert.equal(offline.status(), 503);
  await page.getByText("Connection interrupted.").waitFor();
  await context.setOffline(false);
  await page.waitForURL(host + "/docs?test=offline");
  await page.waitForFunction(
    () =>
      !!document.querySelector(".workspace-lens") &&
      !history.state?.avReconnecting,
  );
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);
  assert.deepEqual(errors, []);
  console.log("Offline recovery, no cached pages, no page errors");
} finally {
  await browser.close();
}
