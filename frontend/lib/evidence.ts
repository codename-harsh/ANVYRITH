import type { Passage } from "./library";
export type Pin = {
  id: string;
  doc: string;
  page: number;
  chunk: string;
  start: number;
  quote: string;
  before: string;
  after: string;
  question: string;
  note: string;
  tag: string;
};
export const fields = [
  "Question",
  "Sample size",
  "Method",
  "Outcome",
  "Limitations",
] as const;
export type Matrix = Record<string, { pin?: string; note?: string }>;
export function anchor(rows: Passage[], pin: Pin) {
  const row = rows.find((p) => p.page === pin.page && p.chunk_id === pin.chunk);
  if (!row) return;
  const text = row.text_snippet;
  if (text.slice(pin.start, pin.start + pin.quote.length) === pin.quote)
    return { row, start: pin.start };
  const at = text.indexOf(pin.before + pin.quote + pin.after);
  if (at >= 0) return { row, start: at + pin.before.length };
}
export function makePin(
  row: Passage,
  doc: string,
  quote: string,
  question: string,
  offset?: number,
): Pin {
  const text = row.text_snippet;
  const start = offset ?? text.indexOf(quote);
  if (
    start < 0 ||
    !quote.trim() ||
    text.slice(start, start + quote.length) !== quote
  )
    throw Error("Passage changed. Select the text again.");
  return {
    id: crypto.randomUUID(),
    doc,
    page: row.page,
    chunk: row.chunk_id,
    start,
    quote,
    before: text.slice(Math.max(0, start - 60), start),
    after: text.slice(start + quote.length, start + quote.length + 60),
    question: question.slice(0, 500),
    note: "",
    tag: "",
  };
}
export function samePin(a: Pin, b: Pin) {
  return (
    a.doc === b.doc &&
    a.page === b.page &&
    a.chunk === b.chunk &&
    a.start === b.start &&
    a.quote === b.quote
  );
}
const escape = (s: string) =>
  s
    .replace(/[<>]/g, (c) => (c === "<" ? "&lt;" : "&gt;"))
    .replace(/([\\[\]*_`])/g, "\\$1");
export function boardText(rows: { pin: Pin; name: string }[]) {
  return rows
    .map(({ pin: p, name }) =>
      [
        "## " + escape(name) + " · p. " + p.page,
        p.question && "Question — " + escape(p.question),
        "> " + escape(p.quote).replace(/\n/g, "\n> "),
        p.note && "My note — " + escape(p.note),
        p.tag && "Tag — " + escape(p.tag),
      ]
        .filter(Boolean)
        .join("\n\n"),
    )
    .join("\n\n");
}
export function csv(rows: string[][]) {
  return rows
    .map((row) =>
      row
        .map(
          (s) =>
            '"' +
            s
              .replace(/[\u0000-\u001f\u007f]/g, " ")
              .trim()
              .replace(/^([=+@-])/, "'$1")
              .replace(/"/g, '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
}
