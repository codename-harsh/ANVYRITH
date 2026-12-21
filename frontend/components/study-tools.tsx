"use client";
import { useState, useMemo, useEffect } from "react";
import { Check, RotateCcw, ChevronRight, FileText } from "lucide-react";
import type { LocalPaper, Passage } from "@/lib/library";
import {
  concepts,
  flashcard,
  studyPassages,
  stats,
  changes,
} from "@/lib/research";
import { toast } from "sonner";
import {
  grade,
  dueCards,
  deckText,
  type Schedule,
  type Grades,
} from "@/lib/review";
import { Download, CalendarClock } from "lucide-react";
import { save as saveFile } from "@/lib/outputs";
import { readPaper } from "@/lib/library";

export function Revision({
  initialCards = false,
  missed = [],
  onlyMistakes = false,
  startReview = false,
  filename,
  schedule = {},
  scheduleChange,
  rows,
  unit,
  go,
  done,
  setDone,
  save,
}: {
  rows: Passage[];
  unit: string;
  go: (p: Passage) => void;
  initialCards?: boolean;
  missed?: string[];
  onlyMistakes?: boolean;
  startReview?: boolean;
  filename: string;
  schedule?: Schedule;
  scheduleChange: (s: Schedule, ids: string[]) => void;
  done: string[];
  setDone: (d: string[]) => void;
  save: (s: string) => void;
}) {
  const [index, setIndex] = useState(0),
    [reveal, setReveal] = useState(false),
    [cards, setCards] = useState(initialCards);
  const topics = useMemo(() => {
    const deck = studyPassages(rows, 40);
    const extra = rows.filter((r) => missed.includes(r.chunk_id));
    return (
      onlyMistakes
        ? extra
        : [
            ...deck,
            ...extra.filter(
              (r) => !deck.some((p) => p.chunk_id === r.chunk_id),
            ),
          ]
    ).map(flashcard);
  }, [rows, missed, onlyMistakes]);
  const [review, reviewing] = useState(onlyMistakes || startReview);
  const [now, clock] = useState(() => Date.now());
  const ids = topics.map((t) => t.p.chunk_id);
  const due = dueCards(ids, schedule, now);
  const readingCard = review && due.length > 0;
  useEffect(() => {
    // Keep the current question and its grade together if another card
    // becomes due mid-answer. Grading advances the clock immediately.
    if (readingCard) return;
    const tick = () => clock(Date.now());
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, [readingCard]);
  const nextDue = Math.min(
    ...ids.map((id) => schedule[id]?.due ?? Infinity).filter((d) => d > now),
  );
  const active = review
    ? topics.find((t) => t.p.chunk_id === due[0])
    : undefined;
  const current = topics[index];
  function rate(score: Grades) {
    if (!active) return;
    const id = active.p.chunk_id,
      when = Date.now();
    const next = grade(schedule, id, score, when);
    const learned = new Set(done);
    if (score === "again") learned.delete(id);
    else learned.add(id);
    scheduleChange(next, [...learned]);
    clock(when);
    setReveal(false);
  }
  if (!current)
    return (
      <p>
        No complete study sentences found. Select a different chapter or check
        the extracted text.
      </p>
    );
  const count = topics.filter((t) => done.includes(t.p.chunk_id)).length;
  function toggle(id: string) {
    setDone(done.includes(id) ? done.filter((x) => x !== id) : [...done, id]);
  }
  return (
    <>
      <div className="bar">
        <h2>{onlyMistakes ? "Review mistakes" : "Revision chart"}</h2>
        <button
          onClick={() => {
            reviewing(false);
            setCards(!cards);
            setReveal(false);
          }}
        >
          {cards ? "Chart" : "Flashcards"}
        </button>
      </div>
      <div className="meter">
        <div style={{ width: (count / topics.length) * 100 + "%" }} />
      </div>
      <small>
        {count} of {topics.length} reviewed ·{" "}
        {rows.length > topics.length ? "Selected passages" : "Source passages"}
      </small>
      <div className="review-bar">
        <button
          aria-pressed={review}
          onClick={() => {
            clock(Date.now());
            reviewing(!review);
            setReveal(false);
          }}
        >
          <CalendarClock size={16} />
          {review ? "Exit review" : "Review due"} · {due.length}
        </button>
        <button
          title="Export the current deck as plain text with source pages"
          onClick={() => {
            saveFile(
              new Blob([deckText(topics, unit, filename)], {
                type: "text/tab-separated-values;charset=utf-8",
              }),
              "Anvyrith-cards.tsv",
            );
            toast.success("Import the TSV into Anki as Basic cards.");
          }}
        >
          <Download size={16} />
          Export for Anki
        </button>
      </div>
      {review ? (
        <section className="review-session" aria-live="polite">
          {active ? (
            <>
              <small>
                {due.length} left ·{" "}
                {schedule[active.p.chunk_id] ? "Scheduled review" : "New card"}
              </small>
              <p dir="auto">{reveal ? active.idea : active.quiz}</p>
              {(!onlyMistakes || reveal) && (
                <button className="review-source" onClick={() => go(active.p)}>
                  View source · {unit} {active.p.page}
                </button>
              )}
              {reveal ? (
                <>
                  <h3>How well did you remember?</h3>
                  <div className="review-grades">
                    {(["again", "good", "easy"] as const).map((score, i) => {
                      const days = grade(
                        schedule,
                        active.p.chunk_id,
                        score,
                        now,
                      )[active.p.chunk_id].interval;
                      return (
                        <button key={score} onClick={() => rate(score)}>
                          {["Again", "Good", "Easy"][i]}
                          <small>
                            {days
                              ? days + (days === 1 ? " day" : " days")
                              : "10 min"}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <button className="primary" onClick={() => setReveal(true)}>
                  Reveal answer
                </button>
              )}
            </>
          ) : (
            <>
              <h3>All caught up</h3>
              <p>
                Next review ·{" "}
                {new Date(nextDue).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
              <button
                className="chip"
                onClick={() => {
                  reviewing(false);
                  setCards(true);
                  setReveal(false);
                }}
              >
                Browse all cards
              </button>
            </>
          )}
        </section>
      ) : cards ? (
        <div className="flash">
          <small>
            Recall the missing term · {index + 1} / {topics.length}
          </small>
          <p dir="auto">{reveal ? current.idea : current.quiz}</p>
          <button className="chip" onClick={() => setReveal(!reveal)}>
            <RotateCcw />
            {reveal ? "Hide" : "Reveal answer"}
          </button>
          <button className="chip" onClick={() => toggle(current.p.chunk_id)}>
            {done.includes(current.p.chunk_id)
              ? "Review again"
              : "Mark learned"}
          </button>
          <div className="bar">
            <button onClick={() => go(current.p)}>
              Source · {unit} {current.p.page}
            </button>
            <button
              onClick={() => {
                setIndex((index + 1) % topics.length);
                setReveal(false);
              }}
            >
              Next <ChevronRight />
            </button>
          </div>
        </div>
      ) : (
        <div className="tree">
          {topics.map(({ p, idea, key }, i) => (
            <div
              key={p.chunk_id}
              className={i === index ? "node selected" : "node"}
            >
              <button
                className="dot"
                aria-label={"Review " + key}
                aria-pressed={done.includes(p.chunk_id)}
                onClick={() => toggle(p.chunk_id)}
              >
                {done.includes(p.chunk_id) ? <Check /> : i + 1}
              </button>
              <button
                className="branch"
                onClick={() => {
                  setIndex(i);
                  go(p);
                }}
              >
                <b className="capitalize">{key}</b>
                <small>
                  {unit} {p.page} · {p.chunk_id}
                </small>
              </button>
              {i === index && (
                <div className="branch-body">
                  <p>{idea}</p>
                  <button
                    onClick={() =>
                      save(idea + " (" + unit + " " + p.page + ")")
                    }
                  >
                    + Save to notes
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function MapView({
  rows,
  unit,
  go,
}: {
  rows: Passage[];
  unit: string;
  go: (p: Passage) => void;
}) {
  const data = useMemo(() => {
    const topics = concepts(rows.map((p) => p.text_snippet).join(" "), 8);
    return topics.map((name, i) => ({
      name,
      x: 50 + 35 * Math.sin((2 * Math.PI * i) / topics.length),
      y: 50 - 37 * Math.cos((2 * Math.PI * i) / topics.length),
      links: rows.filter((p) => p.text_snippet.toLowerCase().includes(name)),
    }));
  }, [rows]);
  const [index, set] = useState(0);
  if (!data.length) return <p>No repeated terms to map.</p>;
  const current = data[index];
  return (
    <>
      <h2>Concept map</h2>
      <small>
        Lines connect terms found in the same passage. Select a term to inspect
        the evidence.
      </small>
      <div className="graph">
        <svg width="100%" height="100%">
          {data.map(
            (a, i) =>
              a.links.some((p) => current.links.includes(p)) && (
                <line
                  key={i}
                  x1={a.x + "%"}
                  x2={current.x + "%"}
                  y1={a.y + "%"}
                  y2={current.y + "%"}
                  stroke="currentColor"
                  strokeDasharray="4 3"
                />
              ),
          )}
        </svg>
        {data.map((a, i) => (
          <button
            key={i}
            style={{ top: a.y + "%", left: a.x + "%" }}
            aria-pressed={i === index}
            onClick={() => set(i)}
          >
            {a.name}
          </button>
        ))}
      </div>
      {current.links.slice(0, 15).map((p) => (
        <button className="row" key={p.chunk_id} onClick={() => go(p)}>
          <FileText />
          {unit} {p.page}
          <span className="line-clamp-2">{p.text_snippet}</span>
        </button>
      ))}
    </>
  );
}
export function Compare({
  paper,
  other,
}: {
  paper: LocalPaper;
  other: string;
}) {
  const [diff, set] = useState<ReturnType<typeof changes>>();
  useEffect(() => {
    let stop = false;
    set(undefined);
    readPaper(other)
      .then((second) => {
        if (!stop && second)
          set(
            changes(
              paper.passages.map((p) => p.text_snippet).join("\n"),
              second.passages.map((p) => p.text_snippet).join("\n"),
            ),
          );
      })
      .catch(() => toast.error("Could not read comparison file."));
    return () => {
      stop = true;
    };
  }, [paper, other]);
  return diff ? (
    <>
      <h2>Version comparison</h2>
      <small>
        Sentence changes from the open document to the second selection. Order
        and formatting are ignored.
      </small>
      {(["removed", "added"] as const).map((k) => (
        <div key={k}>
          <h3 className="mt-4 capitalize">
            {k} · {diff[k].length}
          </h3>
          {diff[k].slice(0, 100).map((s, i) => (
            <p className={"diff " + k} key={i}>
              {s}
            </p>
          ))}
          {diff[k].length > 100 && <small>Showing first 100</small>}
        </div>
      ))}
    </>
  ) : (
    <p>Reading documents…</p>
  );
}
export function Numbers({ paper }: { paper: LocalPaper }) {
  const [rows, set] = useState<string[][]>([]),
    [col, setCol] = useState(0);
  useEffect(() => {
    void (async () => {
      const { default: Papa } = await import("papaparse");
      const data = Papa.parse<string[]>(await paper.file.text(), {
        skipEmptyLines: true,
      });
      set(data.data);
      if (data.errors.length)
        toast.warning("Some CSV rows may have parsing issues.");
    })().catch(() => toast.error("Could not read CSV."));
  }, [paper]);
  const result = stats(rows.slice(1).map((r) => r[col] ?? ""));
  return (
    <>
      <h2>Column statistics</h2>
      <small>
        First row treated as headers. Blank and non-numeric cells excluded. SD
        uses population variance.
      </small>
      <select
        className="my-4"
        value={col}
        onChange={(e) => setCol(+e.target.value)}
      >
        {rows[0]?.map((c, i) => (
          <option key={i} value={i}>
            {c || "Column " + (i + 1)}
          </option>
        ))}
      </select>
      {result ? (
        Object.entries(result).map(([k, v]) => (
          <div className="row capitalize" key={k}>
            {k}
            <b className="ml-auto">
              {v.toLocaleString(undefined, { maximumFractionDigits: 6 })}
            </b>
          </div>
        ))
      ) : (
        <p>No numeric values in this column.</p>
      )}
    </>
  );
}
