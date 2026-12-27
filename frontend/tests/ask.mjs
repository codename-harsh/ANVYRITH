import { test } from "node:test";
import assert from "node:assert/strict";
import { askDevice, cited, evidence, quoted } from "../lib/ask.ts";

const row = (page, n, text) => ({
  page,
  chunk_id: `p${page}-c${n}`,
  text_snippet: text,
  doc_id: "d",
  filename: "notes.pdf",
});
const all = [
  row(1, 0, "Osmosis moves water across a membrane. It needs no energy."),
  row(2, 0, "Diffusion spreads particles from high to low concentration."),
  row(2, 1, "Active transport moves particles and needs energy from ATP."),
  row(3, 0, "Mitochondria release energy by breaking down glucose."),
  ...Array.from({ length: 30 }, (_, i) => row(i + 4, 0, `Filler line ${i}.`)),
];
const ask = (r) => ({ question: "", page: 2, pins: [], ...r });

test("the selection comes first, then the text around it", () => {
  const pin = { ...all[2], text_snippet: "needs energy from ATP" };
  const rows = evidence(all, ask({ question: "Why?", pins: [pin] }));
  assert.equal(rows[0], pin);
  assert.deepEqual(
    rows.slice(1).map((p) => p.chunk_id),
    ["p2-c1", "p3-c0", "p2-c0"],
  );
});

test("a page question reads that page, and a typed one the whole document", () => {
  const page = evidence(all, ask({ question: "Explain", pageOnly: true }));
  assert.deepEqual(page.slice(0, 2), [all[1], all[2]]);
  assert.ok(page.every((p) => p.page <= 3));
  const typed = evidence(all, ask({ question: "glucose mitochondria" }));
  assert.ok(typed.includes(all[1]) && typed.includes(all[3]));
  assert.ok(typed.length <= 10);
  assert.equal(new Set(typed).size, typed.length);
});

test("on-device answers are copied from the document with matching sources", () => {
  const reply = askDevice(all, ask({ question: "glucose" }));
  assert.equal(reply.citations[0].chunk_id, "p3-c0");
  assert.match(reply.answer, /breaking down glucose\. \[S1\]/);
  const key = askDevice(all, ask({ question: "Key lines", pageOnly: true }));
  assert.equal(key.citations.length, 2);
  for (const [i, part] of key.answer.split("\n\n").entries())
    assert.ok(all[i + 1].text_snippet.includes(part.replace(/ \[S\d\]$/, "")));
});

test("related lines never repeat the selection itself", () => {
  const pin = { ...all[2], text_snippet: "needs energy" };
  const reply = askDevice(all, ask({ question: "Related", pins: [pin] }));
  assert.ok(reply.citations.length);
  assert.ok(reply.citations.every((c) => c.chunk_id !== "p2-c1"));
});

test("sources are renumbered in reading order and unknown ones dropped", () => {
  const { answer, citations } = cited("B [S3]. A [S1]. C [S99]. B [S3].", all);
  assert.equal(answer, "B [S1]. A [S2]. C . B [S1].");
  assert.deepEqual(citations, [all[2], all[0]]);
});

test("a citation marks the quoted line, or the passage behind a summary", () => {
  const entry = {
    answer: "It needs no energy. [S1] Cells burn sugar. [S2]",
    citations: [all[0], all[3]],
  };
  assert.equal(quoted(entry, all[0]), "It needs no energy.");
  assert.equal(quoted(entry, all[3]), all[3].text_snippet);
});
