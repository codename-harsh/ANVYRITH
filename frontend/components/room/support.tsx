"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Square, Trash2, X } from "lucide-react";
import { Answer } from "../desk";
import type { Clip } from "../reader";
import type { Entry, LocalPaper, Passage } from "@/lib/library";
import { quoted } from "@/lib/ask";
import { flashcard, studyPassages, type Evidence } from "@/lib/research";
import { grade, type Grades, type Schedule } from "@/lib/review";
import { pace } from "@/lib/pace";
import type { Asking } from "./use-ask";
import type { Mark } from "./marks";

export type Tab = "ask" | "saved" | "plan";
export type Book = {
  notes: string;
  clips: Clip[];
  done: string[];
  project: string;
  others: string[];
  missed?: string[];
  schedule?: Schedule;
  exam?: string;
};

export function Support({
  paper,
  page,
  count,
  unit,
  guest,
  cloud,
  ask,
  tab,
  setTab,
  pins,
  unpin,
  book,
  save,
  show,
  close,
}: {
  paper: LocalPaper;
  page: number;
  count: number;
  unit: string;
  guest: boolean;
  cloud: boolean;
  ask: Asking;
  tab: Tab;
  setTab: (t: Tab) => void;
  pins: Evidence[];
  unpin: () => void;
  book: Book;
  save: (change: (b: Book) => Partial<Book>) => void;
  show: (m: Mark) => void;
  close: () => void;
}) {
  const tabs: [Tab, string][] = [
    ["ask", "Ask"],
    [
      "saved",
      "Highlights" + (book.clips.length ? " " + book.clips.length : ""),
    ],
    ["plan", "Exam plan"],
  ];
  return (
    <aside className="room-side" aria-label="Reading support">
      <header>
        <nav aria-label="Support">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              aria-current={tab === key ? "true" : undefined}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        <button
          className="room-icon"
          aria-label="Close support"
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      {tab === "ask" && (
        <Ask
          {...{ paper, page, unit, guest, cloud, ask, pins, unpin, save, show }}
        />
      )}
      {tab === "saved" && (
        <Saved clips={book.clips} unit={unit} save={save} show={show} />
      )}
      {tab === "plan" && (
        <Plan {...{ page, count, unit, exam: book.exam || "", save }} />
      )}
    </aside>
  );
}

function Ask({
  paper,
  page,
  unit,
  guest,
  cloud,
  ask,
  pins,
  unpin,
  save,
  show,
}: Pick<
  Parameters<typeof Support>[0],
  | "paper"
  | "page"
  | "unit"
  | "guest"
  | "cloud"
  | "ask"
  | "pins"
  | "unpin"
  | "save"
  | "show"
>) {
  const [text, write] = useState("");
  const [test, setTest] = useState(0); // The page being tested, 0 when closed.
  const field = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const { turns, asking, preview, failed, unsent } = ask;
  const place = unit.toLowerCase();
  useEffect(() => {
    if (pins.length) field.current?.focus({ preventScroll: true });
  }, [pins]);
  // Start a new answer at its question, so it reads from the top.
  useEffect(() => {
    const list = end.current?.parentElement;
    if (!list) return;
    const last = list.querySelector<HTMLElement>(".room-turn:last-of-type");
    list.scrollTop =
      asking || unsent || failed || !last
        ? list.scrollHeight
        : last.offsetTop - 12;
  }, [turns, asking, unsent, failed]);
  useEffect(() => {
    if (test) end.current?.scrollIntoView({ block: "end" });
  }, [test]);
  function send() {
    if (!text.trim() || asking) return;
    setTest(0);
    ask.run({ question: text.trim(), page, pins });
    write("");
    unpin();
  }
  function jump(entry: Entry, c: Passage) {
    const quote = quoted(entry, c);
    // A selection is stored as its own slice, so look the passage up again.
    const row = paper.passages.find(
      (p) => p.page === c.page && p.chunk_id === c.chunk_id,
    );
    show({
      page: c.page,
      chunk: c.chunk_id,
      quote,
      start: Math.max(0, row?.text_snippet.indexOf(quote) ?? 0),
    });
  }
  return (
    <>
      <div className="room-list" aria-live="polite">
        {!turns.length && !asking && !unsent && !failed && !test && (
          <p className="room-hint">
            Select a line on the {place} to{" "}
            {ask.ai ? "have it explained" : "find related lines"}, or ask about
            anything in the document. This panel stays closed until you open it.
          </p>
        )}
        {turns.map((entry) => (
          <div className="room-turn" key={entry.id}>
            <Answer
              entry={entry}
              ai={!entry.model?.startsWith("On device")}
              jump={(c) => jump(entry, c)}
            />
          </div>
        ))}
        {asking && (
          <div className="room-wait" role="status">
            <b dir="auto">{asking.question}</b>
            <p dir="auto">{preview || "Reading the document…"}</p>
          </div>
        )}
        {unsent && (
          <div className="room-wait" role="group" aria-label="Share with AI">
            <b>Send this to AI?</b>
            <p>
              Your question and a few passages from this document go to{" "}
              {guest
                ? "Google Gemini, on the shared guest allowance"
                : "OpenRouter and its model providers"}
              . The file itself is not sent.
            </p>
            <div>
              <button className="room-main" onClick={ask.allow}>
                Allow this session
              </button>
              <button onClick={ask.stay}>Stay on device</button>
            </div>
          </div>
        )}
        {failed && (
          <div className="room-wait" role="alert">
            <b>No answer yet</b>
            <p>{failed.why}</p>
            <div>
              <button
                className="room-main"
                onClick={() => ask.run(failed.request)}
              >
                Try again
              </button>
              {ask.ai && (
                <button onClick={ask.stay}>Search on device instead</button>
              )}
            </div>
          </div>
        )}
        {test > 0 && (
          <Recall
            key={test}
            rows={paper.passages.filter((p) => p.page === test)}
            label={unit + " " + test}
            save={save}
            close={() => setTest(0)}
          />
        )}
        <div ref={end} />
      </div>
      <div className="room-ask">
        <div className="room-quick">
          <button
            disabled={!!asking}
            onClick={() => {
              setTest(0);
              ask.run({
                question: ask.ai
                  ? "Explain " + place + " " + page + " in simple terms."
                  : "Key lines on " + place + " " + page,
                page,
                pins: [],
                pageOnly: true,
              });
            }}
          >
            {ask.ai ? "Explain" : "Key lines from"} {place} {page}
          </button>
          <button onClick={() => setTest(page)}>Test me on it</button>
        </div>
        {!!pins.length && (
          <div className="room-pin">
            <q dir="auto">{pins.map((p) => p.text_snippet).join(" ")}</q>
            <button aria-label="Remove selected text" onClick={unpin}>
              <X size={14} />
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea
            ref={field}
            aria-label="Question"
            placeholder={
              !ask.ai
                ? "Words to find in the document"
                : pins.length
                  ? "Ask about the selected text"
                  : "Ask in any language"
            }
            rows={2}
            maxLength={2000}
            value={text}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send();
              }
            }}
          />
          {asking ? (
            <button type="button" aria-label="Stop" onClick={ask.cancel}>
              <Square size={15} />
            </button>
          ) : (
            <button aria-label="Ask" disabled={!text.trim()}>
              <ArrowUp size={18} />
            </button>
          )}
        </form>
        <div className="room-foot">
          {cloud ? (
            <label>
              <input
                type="checkbox"
                checked={ask.ai}
                disabled={!!asking}
                onChange={(e) => ask.switchAI(e.target.checked)}
              />{" "}
              Use AI
            </label>
          ) : (
            <span>Searching on this device</span>
          )}
          {!!turns.length && (
            <a
              href={
                "/chat?doc=" +
                encodeURIComponent(paper.id) +
                "&entry=" +
                encodeURIComponent(turns.at(-1)!.id)
              }
            >
              Continue in Studio
            </a>
          )}
        </div>
      </div>
    </>
  );
}

// Fill-in-the-blank cards made from the page itself. Grades feed the same
// schedule as the Studio's revision chart.
function Recall({
  rows,
  label,
  save,
  close,
}: {
  rows: Passage[];
  label: string;
  save: (change: (b: Book) => Partial<Book>) => void;
  close: () => void;
}) {
  const [cards] = useState(() => studyPassages(rows, 4).map(flashcard));
  const [at, move] = useState(0);
  const [open, reveal] = useState(false);
  const card = cards[at];
  function score(g: Grades) {
    const id = card.p.chunk_id;
    save((b) => ({
      schedule: grade(b.schedule || {}, id, g, Date.now()),
      ...(g === "again" && {
        missed: [...new Set([...(b.missed || []), id])],
      }),
    }));
    reveal(false);
    move(at + 1);
  }
  return (
    <section className="room-card" aria-label="Recall test">
      <small>
        {label}
        {card && " · " + (at + 1) + " of " + cards.length}
      </small>
      {card ? (
        <>
          <p dir="auto">{open ? card.idea : card.quiz}</p>
          {open ? (
            <div>
              <button className="room-main" onClick={() => score("good")}>
                I knew it
              </button>
              <button onClick={() => score("again")}>
                Show me again later
              </button>
            </div>
          ) : (
            <div>
              <button className="room-main" onClick={() => reveal(true)}>
                Show answer
              </button>
              <button onClick={close}>Close</button>
            </div>
          )}
        </>
      ) : (
        <>
          <p>
            {cards.length
              ? "Done. These cards come back in the Studio's revision chart."
              : "Nothing here makes a fair recall question. Try the next one."}
          </p>
          <div>
            <button onClick={close}>Close</button>
          </div>
        </>
      )}
    </section>
  );
}

function Saved({
  clips,
  unit,
  save,
  show,
}: {
  clips: Clip[];
  unit: string;
  save: (change: (b: Book) => Partial<Book>) => void;
  show: (m: Mark) => void;
}) {
  if (!clips.length)
    return (
      <div className="room-list">
        <p className="room-hint">
          Select text and choose Highlight. Your highlights and notes collect
          here for a last look before the exam.
        </p>
      </div>
    );
  return (
    <ul className="room-list room-saved">
      {[...clips]
        .sort((a, b) => a.page - b.page || a.start - b.start)
        .map((clip) => (
          <li key={clip.id}>
            <button className="room-quote" onClick={() => show(clip)}>
              <small>
                {unit} {clip.page}
              </small>
              <span dir="auto">{clip.quote}</span>
            </button>
            <div>
              <input
                aria-label={"Note for " + clip.quote.slice(0, 40)}
                placeholder="Add a note"
                defaultValue={clip.comment}
                maxLength={500}
                onBlur={(e) => {
                  const comment = e.target.value;
                  if (comment !== clip.comment)
                    save((b) => ({
                      clips: b.clips.map((c) =>
                        c.id === clip.id ? { ...c, comment } : c,
                      ),
                    }));
                }}
              />
              <button
                className="room-icon"
                aria-label={"Remove highlight " + clip.quote.slice(0, 40)}
                onClick={() =>
                  save((b) => ({
                    clips: b.clips.filter((c) => c.id !== clip.id),
                  }))
                }
              >
                <Trash2 size={15} />
              </button>
            </div>
          </li>
        ))}
    </ul>
  );
}

function Plan({
  page,
  count,
  unit,
  exam,
  save,
}: {
  page: number;
  count: number;
  unit: string;
  exam: string;
  save: (change: (b: Book) => Partial<Book>) => void;
}) {
  const plan = exam ? pace(exam, page, count) : undefined;
  const units = (n: number) =>
    n + " " + unit.toLowerCase() + (n === 1 ? "" : "s");
  return (
    <div className="room-list room-plan">
      <label>
        Exam date
        <input
          type="date"
          value={exam}
          onChange={(e) => save(() => ({ exam: e.target.value }))}
        />
      </label>
      {plan ? (
        <>
          <strong>
            {units(plan.daily)} {plan.days > 1 ? "a day" : "today"}
          </strong>
          <p>
            {units(plan.left)} left from {unit.toLowerCase()} {page}.{" "}
            {plan.days
              ? plan.days + (plan.days === 1 ? " day" : " days") + " to go."
              : "The exam is today."}
          </p>
        </>
      ) : (
        <p>
          {exam
            ? "That date has passed. Pick the next one."
            : "Set the date to see how much to read each day. It updates as you read."}
        </p>
      )}
    </div>
  );
}
