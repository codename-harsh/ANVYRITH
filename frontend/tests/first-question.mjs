import test from "node:test";
import assert from "node:assert/strict";
import { intent } from "../lib/intent.ts";
import { search } from "../lib/search.ts";
const a =
  "The spaced practice group scored an average of 16 out of 20 on the quiz.";
const b = "The rereading group scored 12 out of 20.";
const paper = (...lines) =>
  lines.map((text_snippet, i) => ({
    text_snippet,
    page: i + 1,
    chunk_id: "p" + (i + 1) + "-c0",
  }));
const rows = paper(
  "After a week the students took the same 20-question quiz.",
  "Results. " +
    a +
    " " +
    b +
    " This pilot did not check retention beyond one week.",
);
const q = "How did the groups score on the quiz? Cite the page.";
const other =
  "What were the scores of the spaced practice group and the rereading group?";
test("Questions about tools stay in chat", () => {
  for (const msg of [
    q,
    "Quiz mein dono groups ke scores kya the?",
    "Did flashcards help?",
    "Who introduced the concept map?",
    "Compare groups A and B",
    "How did they make the quiz?",
  ])
    assert.equal(intent(msg), "chat", msg);
  for (const msg of [
    "Quiz me",
    "Make a practice quiz",
    "Quiz bana do",
    "Quiz me on chapter 3",
  ])
    assert.equal(intent(msg), "quiz", msg);
  assert.equal(intent("Create flashcards"), "cards");
  assert.equal(intent("Compare these two papers"), "compare");
});
test("Both scores share the citation with no unrelated text", () => {
  for (const msg of [other, q, "Quiz mein dono groups ke scores kya the?"]) {
    const result = search(rows, msg);
    assert.ok(result.answer.includes(a + " " + b), result.answer);
    assert.doesNotMatch(result.answer, /retention|After a week/);
    assert.deepEqual(result.citations, [rows[1]]);
  }
});
test("Separate pages stay ordered, duplicates removed and gaps labeled", () => {
  const result = search(paper(b, a, b), other);
  assert.deepEqual(
    result.citations.map((c) => c.page),
    [1, 2],
  );
  assert.equal(search(rows, "Volcano activity").citations.length, 0);
  assert.match(search(paper(a), other).answer, /partial/i);
});
