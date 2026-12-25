// Run against a production build with PLAYWRIGHT_CORE set as in workspace.mjs.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_CORE || "playwright-core",
);
const host = new URL(process.argv[2] || "http://127.0.0.1:3000").origin;
const dir = mkdtempSync(join(tmpdir(), "av-direct-"));
console.log("Screenshots", dir);
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    reducedMotion: "no-preference",
    viewport: { width: 1280, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem("anvyrith-motion", "off"),
  );
  async function direct(path) {
    const r = await page.goto(host + path, { waitUntil: "domcontentloaded" });
    assert.equal(r.status(), 200);
    assert.equal(page.url(), host + path);
    assert.equal(r.request().redirectedFrom(), null);
  }
  await direct("/");
  const glass = page.locator('.liquid-stage[data-optics="glass"]');
  await glass.waitFor();
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
  await page.waitForTimeout(1800);
  const clip = { x: 420, y: 400, width: 440, height: 220 };
  async function moving() {
    const a = await page.screenshot({ clip });
    await page.waitForTimeout(600);
    assert.ok(!a.equals(await page.screenshot({ clip })));
  }
  await moving();
  await page.screenshot({ path: join(dir, "home.png") });
  await page
    .getByRole("button", { name: "Pause background animations" })
    .first()
    .click();
  await glass.waitFor({ state: "detached" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await glass.waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator('.landing[data-paused="true"]').waitFor();
  await glass.waitFor();
  await page.waitForTimeout(500);
  await moving();
  assert.equal(await page.locator(".pointer-light").count(), 0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  await glass.waitFor();
  await page.waitForTimeout(1900);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.screenshot({ path: join(dir, "phone.png") });
  await direct("/docs");
  await direct("/chat?tool=revision");
  await direct("/");
  assert.deepEqual(errors, []);
  console.log(
    "Direct navigation, returning visitor, autoplay, pause, reduced motion and mobile passed",
  );

  const fallback = await browser.newPage({ reducedMotion: "no-preference" });
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl" ? null : original.call(this, type, ...args);
    };
    HTMLMediaElement.prototype.play = () =>
      Promise.reject(new Error("blocked"));
  });
  await fallback.goto(host, { waitUntil: "domcontentloaded" });
  await fallback.locator('.liquid-stage[data-optics="waiting"]').waitFor();
  assert.equal(
    await fallback
      .locator(".liquid-stage")
      .evaluate((el) => getComputedStyle(el, "::after").animationName),
    "poster-light",
  );
  console.log("Blocked autoplay and missing WebGL fallback passed");
} finally {
  await browser.close();
}
