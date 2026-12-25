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
  // Read the frame while the pointer is moving. A locator round trip on a
  // software GPU can take longer than the trail's entire 420 ms lifetime.
  const trackInk = () =>
    trail.evaluate((el) => {
      const sample = () =>
        requestAnimationFrame(() => {
          let d = el
              .getContext("2d")
              .getImageData(0, 0, el.width, el.height).data,
            n = 0;
          for (let i = 3; i < d.length; i += 4) if (d[i] > 29) n++;
          el.dataset.ink = String(n);
        });
      window.addEventListener("pointermove", sample, { once: true });
    });
  const ink = async () => Number(await trail.getAttribute("data-ink"));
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
      if (i === 18) await trackInk();
      await page.mouse.move(92 + i * 25, 300 + Math.sin(i * 0.242) * 83);
    }
    const px = await ink();
    console.log(path, "active pixels", px);
    assert.equal(await trail.getAttribute("data-trail"), "comet");
    assert.ok(px > 40 && px < 2400, "Comet should be visible and narrow");
    await snap("glow" + (idx + 1));
    const target = page
      .locator(
        [
          ".starting-points button",
          ".index-controls .primary",
          ".topic-samples .topic-art",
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
      await snap("styles");
      await click("Off");
      await trail.waitFor({ state: "detached" });
      await page.reload();
      await page.waitForFunction(
        () =>
          document
            .querySelector(".trail-toggle")
            ?.getAttribute("data-enabled") === "false",
      );
      for (const style of [
        "Prism",
        "Stardust",
        "Echo",
        "Dots",
        "Twin",
        "Fine",
        "Comet",
      ]) {
        await click("Cursor trail");
        await click(style);
        await page
          .locator(`.pointer-light[data-trail="${style.toLowerCase()}"]`)
          .waitFor();
        await page.mouse.move(100, 220);
        await trackInk();
        await page.mouse.move(291, 262, { steps: 8 });
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => resolve(true)),
            ),
        );
        const activePixels = await ink();
        assert.ok(
          activePixels > 20,
          style + " rendered " + activePixels + " bright pixels",
        );
        await snap(style);
        if (style === "Twin") {
          await page.reload();
          await page.locator('.pointer-light[data-trail="twin"]').waitFor();
        }
      }
      await click("Cursor trail");
      await page.keyboard.press("Escape");
      assert.equal(await page.locator(".trail-options").count(), 0);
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
  await click("Pause background animations");
  await trail.waitFor();
  await click("Cursor trail");
  await click("Fine");
  await trail.waitFor();
  assert.equal(
    await page
      .locator(".workspace-lens canvas")
      .evaluate((el) => el.style.opacity),
    "0",
  );
  await click("Play background animations");
  await trail.waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page
    .locator('.scene[data-motion="off"] .pointer-light[data-trail="fine"]')
    .waitFor();
  await click("Cursor trail");
  await click("Echo");
  await page.reload();
  await page.locator('.pointer-light[data-trail="echo"]').waitFor();
  await page.evaluate(() => {
    localStorage.removeItem("anvyrith-trail-v3");
    localStorage.removeItem("anvyrith-trail-v2");
    localStorage.removeItem("anvyrith-trail-reduced");
    localStorage.setItem("anvyrith-trail", "off");
    localStorage.setItem("anvyrith-motion", "off");
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await page
    .getByRole("button", { name: "Pause background animations" })
    .first()
    .waitFor();
  await page.locator('.pointer-light[data-trail="comet"]').waitFor();
  await page.waitForFunction(
    () =>
      document.querySelector(".workspace-lens canvas")?.style.opacity === "1",
  );
  await page.evaluate(() => localStorage.setItem("anvyrith-trail", "twin"));
  await page.reload();
  await page.locator('.pointer-light[data-trail="twin"]').waitFor();
  await page.evaluate(() => localStorage.removeItem("anvyrith-trail"));
  console.log("Theme, pause, reduced motion and old preferences passed");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await navShortcuts(page);
  const grid = page.locator(".magic-bento");
  assert.equal(await grid.getAttribute("data-columns"), "4");
  assert.equal(await grid.locator(".glass-icon").count(), 6);
  assert.equal(await grid.locator("a").count(), 10);
  const first = grid.locator("a.magic-bento__card").first();
  await first.hover();
  await page.waitForFunction(
    () =>
      Number(
        document
          .querySelector("a.magic-bento__card")
          ?.style.getPropertyValue("--mb-hot"),
      ) > 0.5,
  );
  await snap("shortcuts");
  await grid.locator('a[href="#quiz"]').click();
  assert.equal(
    await page
      .getByRole("button", { name: "Quick quiz", exact: true })
      .first()
      .getAttribute("aria-pressed"),
    "true",
  );

  const touch = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  touch.on("pageerror", (e) => errors.push(e.message));
  await navShortcuts(touch);
  assert.ok(
    await touch
      .locator(".glass-icon-label")
      .evaluateAll(
        (els) =>
          els.length === 6 &&
          els.every((el) => getComputedStyle(el).opacity === "1"),
      ),
  );
  await touch.screenshot({
    path: dir + "/" + prefix + "-shortcuts-mobile.png",
  });
  await touch.locator(".glass-icon").first().tap();
  await touch.waitForURL(host + "/docs");
  await touch.close();
  console.log("Bento spotlight, quiz, touch labels and library link passed");
  async function navShortcuts(target) {
    await target.goto(host + "/#shortcuts", {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });
    await target.locator(".glass-icon").first().waitFor();
    await target
      .locator("#shortcuts")
      .evaluate((el) =>
        el.scrollIntoView({ behavior: "instant", block: "center" }),
      );
    await target.waitForTimeout(1700);
  }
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
