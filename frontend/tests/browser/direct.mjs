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
    reducedMotion: "reduce",
    viewport: { width: 1280, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("anvyrith-motion", "off");
    localStorage.setItem("anvyrith-trail-v2", "off");
  });
  async function direct(path) {
    const r = await page.goto(host + path, { waitUntil: "domcontentloaded" });
    assert.equal(r.status(), 200);
    assert.equal(page.url(), host + path);
    assert.equal(r.request().redirectedFrom(), null);
  }
  await direct("/docs");
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
  // Cold visit with Windows animations disabled: the chosen trail still draws.
  const trail = page.locator('.pointer-light[data-trail="comet"]');
  await trail.waitFor();
  await page.waitForTimeout(600);
  await page.mouse.move(380, 460);
  await trail.evaluate((el) => {
    window.addEventListener(
      "pointermove",
      () =>
        requestAnimationFrame(() => {
          const pixels = el
            .getContext("2d")
            .getImageData(0, 0, el.width, el.height).data;
          el.dataset.drawn = String(
            pixels.some((alpha, i) => i % 4 === 3 && alpha > 32),
          );
        }),
      { once: true },
    );
  });
  await page.mouse.move(570, 515, { steps: 8 });
  await page.locator('.pointer-light[data-drawn="true"]').waitFor();
  console.log("Comet drew on mouse movement before any click");
  const trigger = page.getByRole("button", { name: "Cursor trail" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  const comet = page.getByRole("button", { name: "Comet", exact: true });
  assert.ok(await comet.evaluate((el) => el.matches(":focus-visible")));
  assert.ok((await comet.boundingBox()).height >= 44);
  await page.keyboard.press("ArrowUp");
  assert.ok(
    await page
      .locator(".trail-options button:last-child")
      .evaluate((el) => el.matches(":focus")),
  );
  await page.keyboard.press("Escape");
  assert.ok(await trigger.evaluate((el) => el.matches(":focus")));
  await trail.waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await trail.waitFor();
  assert.equal(await trail.count(), 1);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.screenshot({ path: join(dir, "phone.png") });
  for (const [width, height] of [
    [375, 812],
    [812, 375],
  ]) {
    await page.setViewportSize({ width, height });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await direct("/docs");
  await direct("/chat?tool=revision");
  await direct("/");
  assert.deepEqual(errors, []);
  console.log(
    "Direct navigation, returning visitor, reduced motion and mobile passed",
  );
} finally {
  await browser.close();
}
