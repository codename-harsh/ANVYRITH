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
  // Cold visit with Windows animations disabled. A soft brightness pulse
  // changes channels by at most 20, so require actual movement of the glass.
  const trail = page.locator('.pointer-light[data-trail="comet"]');
  await trail.waitFor();
  // Compare composited frames, since WebGL may discard its drawing buffer.
  const capture = async () =>
    (await page.screenshot({ clip })).toString("base64");
  const first = await capture();
  await page.waitForTimeout(950);
  const motion = await page.evaluate(
    async (frames) => {
      const probe = document.createElement("canvas");
      probe.width = 100;
      probe.height = 60;
      const ctx = probe.getContext("2d");
      const [a, b] = await Promise.all(
        frames.map(async (data) => {
          const img = new Image();
          img.src = "data:image/png;base64," + data;
          await img.decode();
          ctx.drawImage(img, 0, 0, 100, 60);
          return ctx.getImageData(0, 0, 100, 60).data;
        }),
      );
      let changed = 0;
      for (let i = 1; i < a.length; i += 4)
        if (Math.abs(a[i] - b[i]) > 40) changed++;
      return changed;
    },
    [first, await capture()],
  );
  assert.ok(motion > 80, "glass geometry must animate, not just the light");
  console.log("Autoplay on reduced-motion desktop, changed samples", motion);
  await page.screenshot({ path: join(dir, "home.png") });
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
  await page
    .getByRole("button", { name: "Pause background animations" })
    .first()
    .click();
  await glass.waitFor({ state: "detached" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await glass.waitFor();
  await trail.waitFor();
  await page.locator('.landing[data-paused="true"]').waitFor();
  await page.waitForTimeout(500);
  await moving();
  assert.equal(await trail.count(), 1);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  await glass.waitFor();
  await page.waitForTimeout(1900);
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
    const pause = await page.locator(".lens-bottom .motion-av").boundingBox();
    assert.ok(pause.width >= 44 && pause.height >= 44);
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
    "Direct navigation, returning visitor, autoplay, pause, reduced motion and mobile passed",
  );

  const fallback = await browser.newPage({ reducedMotion: "reduce" });
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl" ? null : original.call(this, type, ...args);
    };
    HTMLMediaElement.prototype.play = () =>
      Promise.reject(new Error("blocked"));
  });
  await fallback.goto(host, { waitUntil: "domcontentloaded" });
  const sheet = fallback
    .locator('.liquid-stage[data-optics="sheets"] .optic-sheets i')
    .first();
  await sheet.waitFor();
  assert.equal(
    await sheet.evaluate((el) => getComputedStyle(el).animationName),
    "glass-fan",
  );
  await fallback
    .getByRole("button", { name: "Pause background animations" })
    .first()
    .click();
  await sheet.waitFor({ state: "hidden" });
  console.log("Blocked autoplay and missing WebGL fallback passed");
} finally {
  await browser.close();
}
