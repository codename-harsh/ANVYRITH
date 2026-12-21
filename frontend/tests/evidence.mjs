import { test } from "node:test";
import assert from "node:assert/strict";
import { anchor, makePin, samePin, boardText, csv } from "../lib/evidence.ts";
import { flashcard } from "../lib/research.ts";
const row = {
  page: 2,
  chunk_id: "p2-c0",
  text_snippet: "Data. The spaced practice group scored 16 out of 20. End.",
};
test("Saved excerpts keep context, reject unsupported quotes and reopen after a header change", () => {
  const pin = makePin(row, "a", "16 out of 20", "Score?");
  assert.equal(anchor([row], pin).start, row.text_snippet.indexOf("16"));
  assert.equal(
    anchor([{ ...row, text_snippet: "HEADER " + row.text_snippet }], pin).start,
    pin.start + 7,
  );
  assert.equal(anchor([], pin), undefined);
  assert.equal(
    anchor([{ ...row, text_snippet: "A different paragraph." }], pin),
    undefined,
  );
  assert.throws(() => makePin(row, "a", "not reported", "x"));
  assert.ok(samePin(pin, makePin(row, "a", pin.quote, "Another question")));
  assert.ok(!samePin(pin, makePin(row, "b", pin.quote, "")));
});
test("Markdown distinguishes author notes and cited text, CSV neutralizes formula starters", () => {
  const pin = makePin(row, "a", "16 out of 20", "Score?");
  const md = boardText([
    { pin: { ...pin, note: "small pilot" }, name: "Trial.pdf" },
  ]);
  assert.match(md, /Trial\.pdf · p\. 2/);
  assert.match(md, /> 16 out of 20/);
  assert.match(md, /My note — small pilot/);
  for (const p of ["=", "+", "-", "@"])
    assert.ok(csv([["\t" + p + "SUM(A1)"]]).startsWith("\"'" + p));
  assert.equal(csv([['x"y', "a,b"]]), '"x""y","a,b"');
});
test("Recall favors measured quantities over unrelated adjectives", () => {
  const card = flashcard({
    ...row,
    text_snippet:
      "In this fictional classroom pilot, 48 students studied geography.",
  });
  assert.equal(card.key, "48");
  assert.match(card.quiz, /______ students/);
});
