// Functional checks run in an isolated guest profile, without external inference.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_CORE || "playwright-core",
);
const host = process.argv[2] || "http://127.0.0.1:3000";
const dir = mkdtempSync(path.join(tmpdir(), "av-design-"));
console.log(dir);
const browser = await chromium.launch({
  args: ["--disable-webgl"],
  channel: process.env.BROWSER_CHANNEL,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const visit = async (route) => {
    const response = await page.goto(host + "/" + route, {
      waitUntil: "domcontentloaded",
    });
    assert.equal(response.status(), 200);
    await page.locator(route ? ".workspace-title" : ".mk-open h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
  };
  const snap = async (name) =>
    page.screenshot({ path: path.join(dir, name + ".png") });
  for (const route of ["", "chat", "docs", "discover", "history"]) {
    await visit(route);
    for (const width of [1280, 960, 768, 375, 320]) {
      await page.setViewportSize({ width, height: width < 500 ? 812 : 800 });
      await page.waitForTimeout(320);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 1)
        errors.push(route + " overflow by " + overflow + " at " + width);
      if ([375, 1280, 768].includes(width))
        await snap((route || "home") + width);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    // The landing page has one look, so only working pages switch theme.
    if (route) {
      await click("Switch to light theme");
      await page.waitForTimeout(420);
      await snap(route + "-light");
      await click("Switch to dark theme");
    }
    if (route) {
      await page.keyboard.press("/");
      assert.ok(
        await page
          .locator(".index-filter input:focus,.composer textarea:focus")
          .count(),
        route + " shortcut",
      );
    }
    if (!route) {
      await page.locator("#preview").scrollIntoViewIfNeeded();
      await click("Thermocline");
      await page.waitForFunction(
        () =>
          document.querySelector(".lab-reader h3")?.textContent ===
          "Layers beneath the surface",
      );
    }
    if (route === "chat") {
      await click("More prompts");
      await click("Check the evidence");
      assert.match(
        await page.locator(".composer textarea").inputValue(),
        /strongest evidence/,
      );
      await click("Clear draft");
      assert.equal(await page.locator(".composer textarea").inputValue(), "");
    }
    if (route === "docs") {
      await page.locator(".index-filter input").fill("absent");
      await click("Clear search");
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        click("Add file"),
      ]);
      await chooser.setFiles({
        name: "empty.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.alloc(0),
      });
      await page.getByText("Choose a non-empty document.").waitFor();
      await click("Dismiss");
      const picker = page.locator(".library-index input[type=file]");
      await picker.setInputFiles({
        name: "field-notes.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(
          "A research team studied seasonal light scattering in lakes. The water was turquoise in summer.",
        ),
      });
      await page.waitForURL(/read\?doc=/);
      await visit("docs");
      await page
        .locator(".book-shelf .row")
        .filter({ hasText: "field-notes.txt" })
        .waitFor();
      await picker.setInputFiles({
        name: "readings.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("season,temperature\nsummer,17\nspring,10\n"),
      });
      await page.waitForURL(/chat\?doc=/);
      await visit("docs");
      await page.getByLabel("File type", { exact: true }).selectOption("TXT");
      await click("List view");
      await page.locator(".book-list .doc").waitFor();
      assert.match(
        await page.locator(".book-list .doc").innerText(),
        /field-notes.txt/,
      );
      assert.match(
        await page.locator(".book-list .doc").innerText(),
        /1 passage ·/,
      );
      await snap("filtered");
    }
    if (route === "discover") {
      await click("More topics");
      await page
        .getByRole("button", { name: "Memory consolidation" })
        .waitFor();
      await page.locator(".index-filter input").fill("study");
      await click("Clear search");
      assert.equal(await page.locator(".index-filter input").inputValue(), "");
    }
    console.log("checked", route || "home");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
