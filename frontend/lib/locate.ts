import type { Passage } from "./library";

// A PDF page and its indexed passages hold the same characters with different
// spacing. Positions that ignore whitespace let one point into the other.
export const squeeze = (s: string) => s.replace(/\s/g, "");

// Index in `text` of its nth non-space character.
export function expand(text: string, n: number) {
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i])) continue;
    if (seen === n) return i;
    seen++;
  }
  return text.length;
}

// Every match of `needle`, reduced to the one closest to where the reader was.
export function nearest(text: string, needle: string, near: number) {
  let best = -1;
  if (!needle) return best;
  for (let at = text.indexOf(needle); at >= 0; ) {
    if (best < 0 || Math.abs(at - near) < Math.abs(best - near)) best = at;
    at = text.indexOf(needle, at + 1);
  }
  return best;
}

export type Piece = { row: Passage; start: number; quote: string };

// Turns text selected on a PDF page into exact slices of its passages. A
// selection can cross a passage boundary, so there may be several.
export function locate(rows: Passage[], quote: string, near = 0): Piece[] {
  const texts = rows.map((r) => squeeze(r.text_snippet));
  const needle = squeeze(quote);
  const from = nearest(texts.join(""), needle, near);
  if (from < 0) return [];
  const to = from + needle.length;
  const pieces: Piece[] = [];
  let offset = 0;
  rows.forEach((row, i) => {
    const a = Math.max(from, offset) - offset,
      b = Math.min(to, offset + texts[i].length) - offset;
    offset += texts[i].length;
    if (a >= b) return;
    const start = expand(row.text_snippet, a),
      end = expand(row.text_snippet, b - 1) + 1;
    pieces.push({ row, start, quote: row.text_snippet.slice(start, end) });
  });
  return pieces;
}

// Where a passage slice begins on its page, counted without spaces.
export function offsetOnPage(rows: Passage[], chunk: string, start: number) {
  let offset = 0;
  for (const row of rows) {
    if (row.chunk_id === chunk)
      return offset + squeeze(row.text_snippet.slice(0, start)).length;
    offset += squeeze(row.text_snippet).length;
  }
  return offset;
}
