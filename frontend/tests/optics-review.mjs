import test from "node:test";
import assert from "node:assert/strict";
import { grade, dueCards, deckText } from "../lib/review.ts";
import { readingListRIS } from "../lib/catalogue.ts";
import { flashcard } from "../lib/research.ts";

test("A definition is more useful for recall than a running page header", () => {
  const subject =
    "Glaciers grind rock into fine particles called glacial flour.";
  const card = flashcard({
    page: 1,
    chunk_id: "1",
    text_snippet:
      "FIELD GUIDE / LAKES 02 Colour Clear water absorbs red light. " + subject,
  });
  assert.equal(card.idea, subject);
  assert.ok(card.quiz.includes("______"));
});
import {
  boundedBytes,
  boundedText,
  BodyLimit,
  sameOriginJson,
} from "../lib/request-body.ts";

test("Review queue prioritizes missed cards and isolates the requested chapter", () => {
  const now = 2000;
  const first = grade({}, "c2", "again", now);
  const next = grade(first, "c1", "good", now);
  assert.equal(first.c1, undefined);
  assert.deepEqual(dueCards(["new", "c1", "c2"], next, now), ["new"]);
  assert.deepEqual(dueCards(["new", "c1", "c2"], next, now + 600000), [
    "c2",
    "new",
  ]);
  assert.deepEqual(dueCards(["c1"], next, now + 600000), []);
  assert.equal(grade(next, "c1", "good", now + 86400000).c1.interval, 2);
  assert.equal(grade(next, "c1", "easy", now + 86400000).c1.interval, 4);
});
test("Plain text cards preserve Unicode, neutralize formulas and stay on one line", () => {
  const deck = deckText(
    [{ quiz: "\t=123\n______", idea: "झील\twater", p: { page: 2 } }],
    "Page",
    "Lakes\n2.pdf",
  );
  assert.deepEqual(deck.split("\n"), [
    "#separator:tab",
    "#html:false",
    "'=123 ______\tझील water — Lakes 2.pdf · Page 2",
    "",
  ]);
});
test("RIS handles untrusted metadata, DOI and retraction notes", () => {
  const out = readingListRIS([
    {
      title: "Lakes\nER  - bad",
      year: 2026,
      url: "https://doi.org/10.1234/lakes",
      authors: ["A", "B"],
      retracted: true,
    },
  ]);
  assert.match(out, /DO  - 10\.1234\/lakes/);
  assert.match(out, /AU  - A\r\nAU  - B/);
  assert.match(out, /N1  - Retracted/);
  assert.equal(out.match(/^ER  -/gm).length, 1);
});
test("Request bounds use actual encoded bytes and reject invalid UTF-8", async () => {
  const req = (body) =>
    new Request("https://example.org", { method: "POST", body });
  assert.equal(await boundedText(req("☀"), 3), "☀");
  await assert.rejects(boundedBytes(req("☀"), 2), BodyLimit);
  await assert.rejects(boundedText(req(new Uint8Array([255])), 3), TypeError);
});
test("Body stream stops when total size crosses the limit", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    pull(c) {
      c.enqueue(new Uint8Array(10));
    },
    cancel() {
      cancelled = true;
    },
  });
  const req = new Request("https://example.org", {
    body: stream,
    method: "POST",
    duplex: "half",
  });
  await assert.rejects(boundedBytes(req, 15), BodyLimit);
  assert.equal(cancelled, true);
});
test("Only the configured origin and an exact JSON media type pass", () => {
  const site = "https://example.org";
  const req = (origin, type = "application/json; charset=utf-8") =>
    new Request(site, {
      headers: { origin, host: "example.org", "content-type": type },
    });
  assert.ok(sameOriginJson(req(site), site));
  assert.ok(!sameOriginJson(req(site, "application/jsonp"), site));
  assert.ok(!sameOriginJson(req(site), "https://other.example"));
  assert.ok(!sameOriginJson(req("http://example.org"), site));
});
