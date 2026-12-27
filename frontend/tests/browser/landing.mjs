// Run against a production build: node tests/browser/landing.mjs http://localhost:3000
// Set PLAYWRIGHT_CORE to a playwright-core path if it is installed elsewhere.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_CORE || "playwright-core",
);
const host = new URL(process.argv[2] || "http://127.0.0.1:3000").origin;
const sample = fileURLToPath(
  new URL("../../public/alpine-lakes.pdf", import.meta.url),
);
const launch = (args) =>
  chromium.launch({ channel: process.env.BROWSER_CHANNEL, args });

async function open(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(host, { waitUntil: "load" });
  return { page, errors, context };
}
const scroll = async (page, p) => {
  await page.evaluate((p) => {
    const film = document.querySelector(".mk-film");
    scrollTo({
      top: p * (film.offsetHeight - innerHeight),
      behavior: "instant",
    });
  }, p);
};
// The film eases towards the scroll position, so wait for it to arrive.
const counts = (page, text) =>
  page
    .locator(".mk-count")
    .filter({ hasText: text })
    .waitFor({ timeout: 20000 });

// The film needs a real GPU. Without one the page shows stills by design.
const gpu = await launch(["--enable-gpu", "--ignore-gpu-blocklist"]);
try {
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [320, 640],
  ]) {
    const { page, errors, context } = await open(gpu, width, height);
    const label = width + "px: ";
    const upload = page.getByRole("button", { name: "Upload PDF" }).first();
    const box = await upload.boundingBox();
    assert.ok(box.y + box.height < height, label + "button on first screen");
    await page.locator(".mk-stage canvas[data-ready]").waitFor();
    await counts(page, /412\s*pages in the pile/);
    await scroll(page, 1);
    await counts(page, /1\s*line that answers it/);
    await page.getByText("Your PDF next.").waitFor();
    assert.ok(!(await page.locator("h1").isVisible()), label + "hero has left");
    await scroll(page, 0);
    await counts(page, /412/);
    await page.locator("h1").waitFor();
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    assert.ok(wide <= 0, label + "no sideways scroll");
    assert.deepEqual(errors, []);
    await context.close();
    console.log("film", width);
  }

  const { page, errors, context } = await open(gpu, 1280, 800);
  await page.getByRole("button", { name: "Stop motion" }).click();
  await page.reload();
  await page.locator('.mk-film[data-film="still"]').waitFor();
  assert.equal(await page.locator(".mk-stage canvas").count(), 0);
  await page.getByRole("button", { name: "Play motion" }).click();
  await page.locator(".mk-stage canvas[data-ready]").waitFor();
  console.log("motion choice is remembered");

  await page.getByLabel("Ask about Alpine Lakes").fill("secchi");
  await page.getByRole("button", { name: "Search the sample" }).click();
  await page.locator(".lab-reader mark", { hasText: "Secchi disk" }).waitFor();
  await page.locator("#main-content input[type=file]").setInputFiles(sample);
  await page.waitForURL(/\/read\?doc=/);
  await page.getByRole("region", { name: "Document" }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
  console.log("demo and upload");

  // Leaving for the workspace breaks the page like glass, then gets out of the way.
  for (const motion of ["no-preference", "reduce"]) {
    const { page, errors, context } = await open(gpu, 820, 1180);
    await page.emulateMedia({ reducedMotion: motion });
    await page.evaluate(() => {
      const seen = new MutationObserver(() => (window.broke = true));
      seen.observe(document.querySelector(".shatter"), { attributes: true });
    });
    await page.locator(".mk-tools a[href='/chat?tool=notes']").click();
    await page.waitForURL(/\/chat\?tool=notes$/);
    await page
      .locator(".shatter:not([data-on])")
      .waitFor({ state: "attached" });
    assert.equal(
      await page.evaluate(() => !!window.broke),
      motion !== "reduce",
      "glass with motion " + motion,
    );
    await page.goBack();
    // Back returns to the same place on the page, below the film.
    await page.locator(".mk-tools").waitFor();
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log("glass break");
} finally {
  await gpu.close();
}

// No WebGL at all, then a software GPU: both must get stills, and stay usable.
for (const args of [
  ["--disable-webgl", "--disable-webgl2"],
  ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
]) {
  const plain = await launch(args);
  try {
    const { page, errors } = await open(plain, 1280, 800);
    await page.locator('.mk-film[data-film="still"]').waitFor();
    assert.ok(await page.getByText("Here is the line.").isVisible());
    const chooser = page.waitForEvent("filechooser", { timeout: 5000 });
    await page.getByRole("button", { name: "Upload PDF" }).first().click();
    await chooser;
    assert.deepEqual(errors, []);
    console.log("stills with", args[0]);
  } finally {
    await plain.close();
  }
}
