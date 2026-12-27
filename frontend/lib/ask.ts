import type { Entry, Passage } from "./library.ts";
import {
  contextRows,
  excerpt,
  mapProse,
  shortlist,
  type Evidence,
} from "./research.ts";
import { search } from "./search.ts";
import { lines } from "./stream.ts";

export type Request = {
  question: string;
  page: number;
  // Exact slices the reader selected. They always come first as evidence.
  pins: Evidence[];
  // Stay on the open page instead of searching the whole document.
  pageOnly?: boolean;
};
type Reply = Pick<Entry, "answer" | "citations" | "model">;

// Ten is also the most the guest route accepts without a second model call.
const most = 10;

export function evidence(all: Evidence[], r: Request): Evidence[] {
  if (r.pins.length) {
    const near = contextRows(all, r.pins, most).filter(
      (p) => !r.pins.some((pin) => pin.text_snippet === p.text_snippet),
    );
    return [...r.pins, ...near].slice(0, most);
  }
  const here = all.filter((p) => p.page === r.page);
  if (r.pageOnly) return contextRows(all, here, most);
  return [
    ...new Set([...here.slice(0, 4), ...shortlist(all, r.question)]),
  ].slice(0, most);
}

// Verbatim text only. Nothing here leaves the browser.
export function askDevice(all: Evidence[], r: Request): Reply {
  const model = "On device · exact lines";
  if (r.pageOnly && !r.pins.length) {
    const here = all.filter((p) => p.page === r.page).slice(0, 6);
    return {
      answer: here
        .map((p, i) => excerpt(p) + " [S" + (i + 1) + "]")
        .join("\n\n"),
      citations: here,
      model,
    };
  }
  // Looking for what a selection relates to should not return the selection.
  const rest = all.filter(
    (p) => !r.pins.some((x) => x.chunk_id === p.chunk_id),
  );
  const found = search(
    rest,
    r.pins.length ? r.pins.map((p) => p.text_snippet).join(" ") : r.question,
  );
  if (!found.citations.length)
    return {
      answer: r.pins.length
        ? "Nothing else in this document uses the same words."
        : "No matching text. Try words that appear in the document.",
      citations: [],
      model,
    };
  return {
    answer: found.answer.replace(
      /\[page (\d+), chunk ([^\]]+)\]/g,
      (_, page, id) =>
        "[S" +
        (1 +
          found.citations.findIndex(
            (c) => c.page === Number(page) && c.chunk_id === id,
          )) +
        "]",
    ),
    citations: found.citations,
    model,
  };
}

export async function askAI(
  all: Evidence[],
  r: Request,
  o: {
    owner: string;
    model: string;
    previous?: Entry;
    preview: (text: string) => void;
    signal: AbortSignal;
  },
): Promise<Reply> {
  const picked = evidence(all, r);
  let prior = "The reader is on page " + r.page + " of this document.";
  if (r.pins.length)
    prior +=
      "\nThe reader selected the text numbered " +
      r.pins.map((_, i) => "[S" + (i + 1) + "]").join(", ") +
      ". Focus on that selection, using neighboring passages for context.";
  if (o.previous)
    prior +=
      "\nPrevious question and answer for resolving follow-ups only: " +
      o.previous.question.slice(-400) +
      "\n" +
      o.previous.answer.replace(/\[S\d+\]/g, "").slice(-1500);
  const res = await fetch("/api/study", {
    method: "POST",
    headers: {
      Accept: "application/x-ndjson",
      "Content-Type": "application/json",
      "x-ai-consent": "yes",
      "x-workspace": o.owner,
      "x-model": o.model,
    },
    body: JSON.stringify({
      sources: picked.map((p) => ({
        text: p.text_snippet,
        doc: 0,
        page: p.page > 0 ? p.page : undefined,
      })),
      question: r.question,
      prior,
      job: "chat",
    }),
    signal: AbortSignal.any([o.signal, AbortSignal.timeout(52000)]),
  });
  let data;
  if (res.body && res.headers.get("content-type")?.includes("ndjson"))
    for await (const line of lines(res.body)) {
      const frame = JSON.parse(line);
      if (frame.preview) o.preview(frame.preview);
      else data = frame;
    }
  else data = await res.json().catch(() => null);
  if (!res.ok || !data?.answer)
    throw Error(data?.detail || "AI is unavailable right now.");
  return { ...cited(data.answer, picked), model: data.model };
}

// Number sources in the order the answer uses them and drop the unused ones.
export function cited(answer: string, picked: Evidence[]) {
  const used: number[] = [];
  const text = mapProse(answer, (part) =>
    part.replace(/\[S(\d+)\]/g, (_, n) => {
      if (!picked[+n - 1]) return "";
      if (!used.includes(+n)) used.push(+n);
      return "[S" + (used.indexOf(+n) + 1) + "]";
    }),
  );
  return { answer: text, citations: used.map((n) => picked[n - 1]) };
}

// The words to mark on the page: the quoted line when the answer is verbatim,
// otherwise the whole passage.
export function quoted(entry: Entry, c: Passage) {
  const i = entry.citations?.indexOf(c) ?? -1;
  const line = entry.answer
    .split("[S" + (i + 1) + "]")[0]
    .split(/\[S\d+\]/)
    .at(-1)
    ?.trim();
  return line && c.text_snippet.includes(line) ? line : c.text_snippet;
}
