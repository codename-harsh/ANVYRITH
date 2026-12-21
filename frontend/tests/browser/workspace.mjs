// Run with node tests/browser/workspace.mjs http://localhost:3000.
// Install playwright-core and Chromium or supply PLAYWRIGHT_CORE and BROWSER_CHANNEL.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_CORE || "playwright-core",
);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anvyrith-workspace-"));
console.log("Test screenshots", dir);
const browser = await chromium.launch({
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
  channel: process.env.BROWSER_CHANNEL,
});
try {
  const page = await browser.newPage({
    reducedMotion: "no-preference",
    viewport: { width: 1280, height: 800 },
  });
  const host = process.argv[2] || "http://127.0.0.1:3000";
  const prefix = host.startsWith("https") ? "ship" : "local";
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(26500);
  const paths = ["chat", "docs", "discover", "history"];
  const snap = async (name) =>
    page.screenshot({ path: dir + "/" + prefix + "-" + name + ".png" });
  const nav = async (path) => {
    const r = await page.goto(host + "/" + path, {
      waitUntil: "domcontentloaded",
      timeout: 49000,
    });
    assert.equal(r.status(), 200);
    await page.waitForFunction(
      () =>
        document.querySelector(".workspace-lens canvas")?.style.opacity === "1",
    );
    await page.waitForTimeout(1250);
  };
  const trail = page.locator(".pointer-light"),
    beacon = page.locator(".pointer-beacon");
  const ink = async () =>
    trail.evaluate((el) => {
      let d = el.getContext("2d").getImageData(0, 0, el.width, el.height).data,
        n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 29) n++;
      return n;
    });
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  for (let [idx, path] of paths.entries()) {
    await nav(path);
    await snap("desktop" + (idx + 1));
    const f1 = await page.screenshot({
      clip: { x: 740, y: 130, width: 420, height: 195 },
    });
    await page.waitForTimeout(460);
    const f2 = await page.screenshot({
      clip: { x: 740, y: 130, width: 420, height: 195 },
    });
    assert.ok(!f1.equals(f2));
    await page.mouse.move(92, 322);
    for (let i = 1; i <= 31; i++) {
      await page.mouse.move(92 + i * 25, 300 + Math.sin(i * 0.242) * 83);
    }
    const px = await ink();
    console.log(path, "active pixels", px);
    assert.ok(px > 3500);
    await snap("glow" + (idx + 1));
    const target = page
      .locator(
        [
          ".starting-points button",
          ".index-controls .primary",
          ".topic-samples button",
          ".index-controls .primary",
        ][idx],
      )
      .first();
    await target.hover();
    await page.waitForTimeout(1250);
    await beacon.waitFor({ state: "attached" });
    assert.ok(
      await beacon.evaluate(
        (n) =>
          !n.hidden && getComputedStyle(n, ":after").borderTopWidth !== "0px",
      ),
    );
    await snap("hover" + (idx + 1));
    await page.mouse.move(700, 215);
    if (idx === 0) {
      await click("Cursor trail");
      await trail.waitFor({ state: "detached" });
      await page.reload();
      await page.waitForFunction(
        () =>
          document
            .querySelector(".trail-toggle")
            ?.getAttribute("aria-pressed") === "false",
      );
      await click("Cursor trail");
      await trail.waitFor();
      assert.equal(await trail.count(), 1);
      console.log("Trail preference restored");
    }
    for (let width of [320, 390, 768, 910, 1024, 1140]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(160);
      if (width === 390) {
        await page.waitForTimeout(420);
        await snap("mobile" + (idx + 1));
      }
      const size = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      if (size !== width) console.log(path, width, size);
      assert.ok(size <= width + 1);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  await click("Switch to light theme");
  await page.waitForTimeout(620);
  await snap("day");
  await click("Switch to dark theme");
  await click("Pause animations");
  await trail.waitFor({ state: "detached" });
  await click("Cursor trail");
  await trail.waitFor();
  assert.equal(
    await page
      .locator(".workspace-lens canvas")
      .evaluate((el) => el.style.opacity),
    "0",
  );
  await click("Play animations");
  await trail.waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await trail.waitFor({ state: "detached" });
  console.log("Theme, pause & reduced passed");
  assert.deepEqual(errors, []);
  await page.goto(host + "/docs", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await page.waitForFunction(() =>
    navigator.serviceWorker?.getRegistration().then((r) => !!r?.active),
  );
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  console.log("Worker controls repeated visits");
  await page.context().setOffline(true);
  const response = await page.goto(host + "/history?test=reconnect", {
    waitUntil: "domcontentloaded",
    timeout: 26000,
  });
  console.log("Offline", response.status(), await page.title());
  await page.getByText("Connection interrupted.").waitFor();
  await page.screenshot({ path: dir + "/recovery.png" });
  await page.context().setOffline(false);
  await page.locator(".history-index").waitFor();
  assert.equal(page.url(), host + "/history?test=reconnect");
  assert.equal(
    await page.evaluate(async () => (await caches.keys()).length),
    0,
  );
  console.log("online auto restore, URL and no stored pages passed");
} finally {
  await browser.close();
}
