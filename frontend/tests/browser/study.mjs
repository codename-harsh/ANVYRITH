// Run with node tests/browser/study.mjs http://localhost:3000.
// Install playwright-core and Chromium or supply PLAYWRIGHT_CORE and BROWSER_CHANNEL.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_CORE || "playwright-core",
);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anvyrith-study-"));
console.log("Test screenshots", dir);
const browser = await chromium.launch({
  headless: true,
  channel: process.env.BROWSER_CHANNEL,
});
try {
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 1280, height: 800 },
  });
  const source = await browser.newPage();
  await source.setContent(
    '<div style="page-break-after: always"><h1>Practice and Recall.</h1><h2>Methods.</h2><p>In this fictional classroom pilot, 48 students studied geography. One group practised recall on three separate days. Another group reread their notes in a single session. After a week the students took the same 20-question quiz.</p></div><div><h2>Results.</h2><p>The spaced practice group scored an average of 16 out of 20 on the quiz. The rereading group scored 12 out of 20. This pilot did not check retention beyond one week. The study did not randomly assign students to groups.</p></div>',
  );
  const buffer = await source.pdf({
    format: "A4",
    margin: { top: "25mm", left: "22mm", right: "22mm" },
  });
  await source.close();
  const host = process.argv[2] || "http://127.0.0.1:3000";
  const prefix = host.startsWith("https") ? "release-" : "build-";
  page.setDefaultTimeout(36000);
  page.setDefaultNavigationTimeout(75000);
  const go = async (p = "") => {
    const r = await page.goto(host + p, { waitUntil: "domcontentloaded" });
    assert.equal(r.status(), 200);
  };
  const b = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).first();
  const snap = async (n, t = 500) => {
    await page.waitForTimeout(t);
    await page.screenshot({ path: dir + "/" + prefix + n + ".png" });
  };
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const file = { buffer, name: "pilot.pdf", mimeType: "application/pdf" };
    const q = page.getByLabel("Question", { exact: true });
    const dl = async (name) => {
      const event = page.waitForEvent("download");
      await b(name).click();
      return fs.readFileSync(await (await event).path(), "utf8");
    };
    const upload = async (f) => {
      const pick = page.waitForEvent("filechooser");
      await b("Upload PDF").click();
      await (await pick).setFiles(f);
    };
    await go();
    await page.waitForFunction(
      () => document.querySelector(".lens-cta")?.disabled === false,
    );
    await upload([]);
    await upload({
      name: "bad.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("invalid"),
    });
    await b("Dismiss").click();
    await upload(file);
    await page.waitForURL(/\/read\?doc=/);
    await page.getByRole("link", { name: "Studio", exact: true }).click();
    await q.waitFor();
    // Choose local answers deliberately for this offline study regression.
    await b("Switch research mode").click();
    await b(/On device · text search/).click();
    await page.waitForFunction(
      () =>
        document
          .querySelector('[aria-label="Switch research mode"]')
          ?.getAttribute("aria-pressed") === "false",
    );
    console.log("upload pass");
    for (let [i, text] of [
      "How did the groups score on the quiz? Cite the page.",
      "What were the scores of the spaced practice group and the rereading group?",
    ].entries()) {
      await q.fill(text);
      await q.press("Enter");
      await page.locator(".answer .cite").nth(i).waitFor();
      const answer = await page.locator(".answer").nth(i).innerText();
      assert.match(answer, /16 out of 20/);
      assert.match(answer, /12 out of 20/);
    }
    await page.locator(".answer .cite").last().click();
    await page.waitForSelector(".quote-match");
    assert.match(
      await page.locator(".quote-match").first().innerText(),
      /12 out of 20/,
    );
    await snap("answer");
    await b("PDF").click();
    await page.locator("#page-reader canvas").waitFor();
    await snap("pdf");
    assert.match(await page.locator(".pdf-match").innerText(), /16 out of 20/);
    await b("Text").click();
    console.log("answers pass");
    await page.locator(".evidence-actions button").last().click();
    await page.locator(".evidence-actions button").first().click();
    await b("Notes").click();
    assert.equal(await page.locator(".pin-board .pin").count(), 1);
    await page.getByLabel("Tag", { exact: true }).fill("Results");
    await page.getByLabel("My note", { exact: true }).fill("pilot study");
    await b("Select visible").click();
    assert.match(await dl(/Export Markdown/), /pilot study/);
    await snap("notes");
    await b(/View evidence/).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await b("Back to notes").click();
    await b("Chat").click();
    await page.locator(".answer .cite").last().click();
    await b("Back to answer").waitFor();
    await snap("reader-mobile", 4000);
    await b("Back to answer").click();
    await snap("mobile-back");
    console.log("evidence and mobile pass");
    await page.setViewportSize({ width: 1280, height: 800 });
    await b("Quiz").click();
    let first = page.locator(".quiz-av").first();
    if (await first.locator("input").count()) {
      await first.locator("input").fill("wrong");
      await first.locator("button").first().click();
    } else {
      for (let option of await first.locator("button").all()) {
        await option.click();
        if (await b(/Review mistakes/).count()) break;
      }
    }
    await b(/Review mistakes/).click();
    await b("Reveal answer").click();
    await snap("mistakes");
    await b(/^Good/).click();
    await page.reload();
    await b("Quiz").click();
    await b(/Review mistakes/).click();
    await page.getByText("All caught up").waitFor();
    console.log("review pass");
    await go("/docs");
    await page.locator(".return-row a", { hasText: "Studio" }).click();
    await page.locator(".answer .cite").last().waitFor();
    await b("Notes").click();
    assert.equal(
      await page.getByLabel("Tag", { exact: true }).inputValue(),
      "Results",
    );
    console.log("resume pass");
    await go("/history");
    await b("Oldest first").click();
    await b("Cited").click();
    await page.locator(".peek").first().click();
    const preview = page.locator(".answer-preview");
    await preview.waitFor();
    assert.match(await preview.innerText(), /16 out of 20/);
    await preview.locator("summary").first().click();
    await preview.locator("details[open]").waitFor();
    await snap("history");
    await preview.getByRole("link", { name: "Open conversation" }).click();
    await page.locator(".answer .cite").last().waitFor();
    console.log("history pass");
    await go("/chat");
    await b("Try sample PDF").click();
    await b("Revision chart").waitFor();
    await go("/docs");
    await page.locator(".doc").filter({ hasText: "pilot.pdf" }).first().click();
    await b("Research").click();
    await b("Choose a second paper").click();
    await page
      .getByRole("dialog", { name: "Project & sources" })
      .getByRole("button", { name: /Alpine Lakes.pdf/ })
      .click();
    await b("Done").click();
    await b("Outcome").click();
    await page.getByLabel("Evidence for pilot.pdf").selectOption({ index: 1 });
    await page.getByLabel("Note for pilot.pdf").fill("=Test");
    await b("Open comparison table").click();
    await page
      .getByRole("dialog", { name: "Comparison table" })
      .locator("table")
      .waitFor();
    await snap("compare");
    await page
      .getByRole("dialog", { name: "Comparison table" })
      .getByRole("button", { name: "Close" })
      .click();
    assert.match(await dl(/Export all fields/), /'=Test/);
    await page.reload();
    await b("Research").click();
    await b("Outcome").click();
    assert.equal(
      await page.getByLabel("Note for pilot.pdf").inputValue(),
      "=Test",
    );
    console.log("comparison pass");
    assert.deepEqual(errors, []);
  } catch (e) {
    await snap("functional-error");
    throw e;
  }
} finally {
  await browser.close();
}
