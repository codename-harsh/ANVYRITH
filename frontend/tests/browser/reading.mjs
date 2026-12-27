// Run with node tests/browser/reading.mjs http://localhost:3000.
// Install playwright-core and Chromium or supply PLAYWRIGHT_CORE and BROWSER_CHANNEL.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_CORE || "playwright-core",
);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anvyrith-reading-"));
console.log("Test screenshots", dir);
const host = process.argv[2] || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  headless: true,
  channel: process.env.BROWSER_CHANNEL,
});
const PAGES = 60;
const facts = {
  1: "Osmosis is called the movement of water across a membrane.",
  12: "Mitochondria release usable energy by breaking down glucose.",
  40: "Glucose is stored in the liver as a chain called glycogen.",
};
try {
  const source = await browser.newPage();
  // Page 5 is landscape, so its size differs from the rest.
  await source.setContent(
    "<style>@page{size:A4;margin:24mm}@page wide{size:A4 landscape}section{break-after:page;font:16px/1.6 Georgia}.w{page:wide}</style>" +
      Array.from({ length: PAGES }, (_, i) => {
        const n = i + 1;
        return `<section class="${n === 5 ? "w" : ""}"><h1>Unit ${n}</h1><p>${facts[n] || `Lesson ${n} covers revision topic number ${n * 7}.`}</p>${`<p>Paragraph for unit ${n}, written to fill the page with ordinary words that a student would read slowly.</p>`.repeat(6)}</section>`;
      }).join(""),
  );
  const buffer = await source.pdf({ preferCSSPageSize: true });
  await source.close();

  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
  });
  // This covers on-device answers, also where guest AI is switched on.
  await context.addInitScript(() =>
    localStorage.setItem("anvyrith-mode", "local"),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const snap = (n) => page.screenshot({ path: path.join(dir, n + ".png") });
  const current = async () =>
    Number(await page.getByLabel("Page", { exact: true }).inputValue());
  const at = (n) =>
    page.waitForFunction(
      (n) => document.querySelector(".room-pages select")?.value === String(n),
      n,
    );
  // Drag across a line the way a reader does.
  async function select(n, text) {
    const box = await page.evaluate(
      ([n, text]) => {
        const span = [
          ...document.querySelectorAll(`[data-text="${n}"] :is(span, p)`),
        ].find((s) => s.textContent.includes(text));
        const r = document.createRange();
        r.selectNodeContents(span);
        const b = r.getClientRects()[0];
        return { x: b.x, y: b.y, w: b.width, h: b.height };
      },
      [n, text],
    );
    await page.mouse.move(box.x + 1, box.y + box.h / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.w / 2, box.y + box.h / 2, { steps: 5 });
    await page.mouse.move(box.x + box.w - 1, box.y + box.h / 2, { steps: 5 });
    await page.mouse.up();
    await page.getByRole("toolbar", { name: "Selected text" }).waitFor();
  }
  const drawn = (n) =>
    page.waitForFunction((n) => {
      const sheet = document.querySelector(`[data-sheet="${n}"]`);
      return (
        sheet?.querySelector("canvas")?.width > 0 &&
        sheet.querySelector(".sheet-text span")
      );
    }, n);
  const marked = (name) =>
    page.evaluate(
      (name) => [...(CSS.highlights.get(name) || [])].map(String),
      name,
    );
  const flat = (s) => s.replace(/\s/g, "");

  try {
    // A missing document says so and offers a way out.
    await page.goto(host + "/read?doc=missing");
    await page
      .getByRole("alert")
      .filter({ hasText: "not in your library" })
      .waitFor();
    await page.getByRole("link", { name: "Open your library" }).click();
    await page.waitForURL("**/docs");

    const pick = page.waitForEvent("filechooser");
    await button("Add file").click();
    await (
      await pick
    ).setFiles({
      name: "biology.pdf",
      mimeType: "application/pdf",
      buffer,
    });
    await page.waitForURL("**/read?doc=*");
    const id = new URL(page.url()).searchParams.get("doc");

    // Opens on the pages, with nothing else asking for attention.
    await drawn(1);
    assert.equal(await page.getByLabel("Reading support").count(), 0);
    assert.equal(await page.locator("header.mast, footer").count(), 0);
    assert.ok(
      (await page
        .locator(".sheet canvas")
        .evaluateAll((all) => all.filter((c) => c.width > 0).length)) <= 5,
      "only pages near the reader are drawn",
    );
    await snap("laptop");

    // Moving through the document, and an odd-sized page.
    await page.getByLabel("Page", { exact: true }).selectOption("5");
    await drawn(5);
    const wide = await page.locator('[data-sheet="5"]').boundingBox();
    assert.ok(wide.width > wide.height, "landscape page keeps its shape");
    await page.getByLabel("Page", { exact: true }).selectOption("12");
    await at(12);
    await drawn(12);

    // Opening the panel must not lose the reader's place or resize the page.
    const place = () =>
      page.locator('[data-sheet="12"]').evaluate((e) => {
        const b = e.getBoundingClientRect();
        return [Math.round(b.top), Math.round(b.width)];
      });
    const before = await place();
    await select(12, "Mitochondria");
    await snap("selection");
    await button("Highlight").click();
    await page.waitForFunction(
      () => CSS.highlights.get("av-saved")?.size === 1,
    );
    assert.equal(flat((await marked("av-saved"))[0]), flat(facts[12]));

    await select(12, "Mitochondria");
    await button("Find related").click();
    const side = page.getByLabel("Reading support");
    await side.getByText("chain called glycogen").first().waitFor();
    assert.deepEqual(await place(), before, "the page stayed where it was");
    await snap("related");

    // A source button turns to the line it came from and marks it.
    await side.getByRole("button", { name: /^S1 · p\. 40/ }).click();
    await at(40);
    await page.waitForFunction(
      () => CSS.highlights.get("av-found")?.size === 1,
    );
    assert.match(flat((await marked("av-found"))[0]), /chaincalledglycogen/);
    await snap("source");

    // Typed question on the device.
    await page.keyboard.press("Escape");
    assert.equal(await side.count(), 0);
    await page.keyboard.press("/");
    await page.getByLabel("Question", { exact: true }).fill("osmosis membrane");
    await page.keyboard.press("Enter");
    await side.getByText("movement of water").first().waitFor();

    // Recall test from the page.
    await page.getByLabel("Page", { exact: true }).selectOption("12");
    await at(12);
    await button("Test me on it").click();
    await button("Show answer").click();
    await button("Show me again later").click();

    // Highlights and notes.
    await button("Highlights 1").click();
    const note = side.getByPlaceholder("Add a note");
    await note.fill("Powerhouse question");
    // Closing the panel with the keyboard must not lose a note being typed.
    await page.keyboard.press("Escape");
    await side.waitFor({ state: "hidden" });
    await button("Ask").last().click();

    // Exam plan.
    await button("Exam plan").click();
    const soon = new Date(Date.now() + 7 * 86400000);
    const date = [
      soon.getFullYear(),
      String(soon.getMonth() + 1).padStart(2, "0"),
      String(soon.getDate()).padStart(2, "0"),
    ].join("-");
    await page.getByLabel("Exam date").fill(date);
    await side.getByText("7 pages a day").waitFor();
    await snap("plan");

    // Everything is still there on the next visit, and in the Studio.
    await page.waitForTimeout(400);
    await page.reload();
    await drawn(12);
    assert.equal(await current(), 12);
    await page.waitForFunction(
      () => CSS.highlights.get("av-saved")?.size === 1,
    );
    // The bar's parts stay clear of each other in a narrow window.
    for (const width of [1366, 845, 676]) {
      await page.setViewportSize({ width, height: 768 });
      const gap = await page.evaluate(
        () =>
          document.querySelector(".room-days").getBoundingClientRect().left -
          document.querySelector(".room-pages").getBoundingClientRect().right,
      );
      assert.ok(gap >= 0, "bar overlap at " + width + ": " + gap);
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await button("7 days to exam").click();
    await button("Highlights 1").click();
    assert.equal(await note.inputValue(), "Powerhouse question");
    await side
      .getByRole("button", { name: "Ask", exact: true })
      .first()
      .click();
    await side.getByText("movement of water").first().waitFor();
    await page.getByRole("button", { name: "Close support" }).click();

    // Size, text-only view and paper colours keep the place too.
    await button("Display").click();
    await button("Larger").click();
    await button("Larger").click();
    assert.equal(await current(), 12);
    await button("Text only").click();
    await page.waitForFunction(
      () =>
        !document.querySelector(".sheet") &&
        CSS.highlights.get("av-saved")?.size === 1,
    );
    assert.equal(await current(), 12);
    await button("Dark").click();
    await page.keyboard.press("Escape");
    await snap("text-dark");
    await select(12, "Mitochondria");
    await button("Ask").last().click();
    await side.locator(".room-pin").getByText("Mitochondria").waitFor();
    await button("Display").click();
    await button("Original pages").click();
    await page.keyboard.press("Escape");
    await drawn(12);
    assert.equal(await current(), 12);
    await snap("page-dark");

    await page.goto(host + "/chat?doc=" + id);
    await page.getByRole("button", { name: "Notes", exact: true }).click();
    assert.equal(
      await page.getByPlaceholder("Add a comment").first().inputValue(),
      "Powerhouse question",
    );

    // Other formats read as text.
    await page.goto(host + "/docs");
    const next = page.waitForEvent("filechooser");
    await button("Add file").click();
    await (
      await next
    ).setFiles({
      name: "formulas.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "Speed is distance divided by time.\n\nगति दूरी और समय का अनुपात है।",
      ),
    });
    await page.waitForURL("**/read?doc=*");
    await page.getByText("अनुपात").first().waitFor();

    // Phone and portrait tablet.
    for (const [name, size] of [
      ["phone", { width: 390, height: 844 }],
      ["tablet", { width: 820, height: 1180 }],
    ]) {
      const small = await browser.newContext({
        viewport: size,
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
      });
      const p = await small.newPage();
      p.setDefaultTimeout(15000);
      p.on("pageerror", (e) => errors.push(name + ": " + e.message));
      await p.goto(host + "/docs");
      const file = p.waitForEvent("filechooser");
      await p.getByRole("button", { name: "Add file", exact: true }).tap();
      await (
        await file
      ).setFiles({ name: "biology.pdf", mimeType: "application/pdf", buffer });
      await p.waitForURL("**/read?doc=*");
      await p.getByLabel("Page", { exact: true }).selectOption("12");
      await p.waitForFunction(
        () => document.querySelector('[data-sheet="12"] canvas')?.width > 0,
      );
      assert.equal(await p.evaluate(() => innerWidth), size.width);
      assert.ok(
        await p.evaluate(() => matchMedia("(pointer: coarse)").matches),
      );
      await p.waitForTimeout(300);
      await p.screenshot({ path: path.join(dir, name + ".png") });
      const top = () =>
        p
          .locator('[data-sheet="12"]')
          .evaluate((e) => Math.round(e.getBoundingClientRect().top));
      await p.evaluate(() => {
        const line = [
          ...document.querySelectorAll('[data-text="12"] span'),
        ].find((e) => e.textContent.includes("Mitochondria"));
        getSelection().selectAllChildren(line);
      });
      const bar = p.getByRole("toolbar", { name: "Selected text" });
      await bar.waitFor();
      const box = await bar.boundingBox();
      assert.ok(
        box.x >= 0 &&
          box.x + box.width <= size.width &&
          box.y > size.height / 2,
        name + ": selection bar fits at the bottom",
      );
      await p.screenshot({ path: path.join(dir, name + "-selection.png") });
      await bar.getByRole("button", { name: "Highlight" }).tap();
      await bar.waitFor({ state: "hidden" });
      const was = await top();
      await p.getByRole("button", { name: "Ask", exact: true }).first().tap();
      await p.getByLabel("Reading support").waitFor();
      await p.waitForTimeout(200);
      assert.equal(await top(), was, name + ": page stays above the panel");
      await p.screenshot({ path: path.join(dir, name + "-panel.png") });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name + ": no sideways scroll",
      );
      const short = await p
        .locator(
          ".room-bar :is(button, a), .room-side :is(button, input, textarea)",
        )
        .evaluateAll((all) =>
          all
            .map((e) => [
              e.textContent || e.ariaLabel,
              e.getBoundingClientRect(),
            ])
            .filter(([, b]) => b.width && b.height < 36)
            .map(([t]) => t),
        );
      console.log(name, "small targets:", short);
      await small.close();
    }
    assert.deepEqual(errors, []);
    console.log("reading pass");
  } catch (e) {
    await snap("error");
    throw e;
  }
} finally {
  await browser.close();
}
