import { test } from "node:test";
import assert from "node:assert/strict";
import { locate, offsetOnPage } from "../lib/locate.ts";

const rows = [
  { page: 1, chunk_id: "a", text_snippet: "Heat rises. Cold water sinks." },
  { page: 1, chunk_id: "b", text_snippet: "Heat rises again in spring." },
];

test("a selection with PDF line breaks becomes an exact slice", () => {
  const [piece] = locate(rows, "Cold\nwater  sinks");
  assert.equal(piece.row.chunk_id, "a");
  assert.equal(piece.quote, "Cold water sinks");
  assert.equal(
    rows[0].text_snippet.slice(piece.start, piece.start + piece.quote.length),
    piece.quote,
  );
});

test("a selection across two passages gives a slice of each", () => {
  assert.deepEqual(
    locate(rows, "sinks. Heat rises").map((p) => [p.row.chunk_id, p.quote]),
    [
      ["a", "sinks."],
      ["b", "Heat rises"],
    ],
  );
});

test("repeated text resolves to the copy that was selected", () => {
  assert.equal(locate(rows, "Heat rises", 0)[0].row.chunk_id, "a");
  const second = offsetOnPage(rows, "b", 0);
  assert.equal(locate(rows, "Heat rises", second)[0].row.chunk_id, "b");
});

test("Hindi text keeps its marks, and unknown text finds nothing", () => {
  const hindi = [
    { page: 1, chunk_id: "h", text_snippet: "झील का पानी साफ़ है।" },
  ];
  assert.equal(locate(hindi, "पानी\nसाफ़")[0].quote, "पानी साफ़");
  assert.deepEqual(locate(rows, "volcano"), []);
  assert.deepEqual(locate(rows, "  "), []);
});
