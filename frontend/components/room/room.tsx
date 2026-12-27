"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  MessageSquareText,
  Minus,
  Plus,
  Type,
} from "lucide-react";
import { toast } from "sonner";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useWorkspace } from "../auth-gate";
import { readPaper, type LocalPaper, type Passage } from "@/lib/library";
import { get, update } from "@/lib/store";
import { loadPDF } from "@/lib/imports";
import { locate } from "@/lib/locate";
import { locationLabel, type Evidence } from "@/lib/research";
import { pace } from "@/lib/pace";
import { PdfSheet, TextSheet, type Size } from "./sheets";
import { paints, picked, type Mark, type Picked } from "./marks";
import { Support, type Book, type Tab } from "./support";
import { useAsk } from "./use-ask";

const blank: Book = { notes: "", clips: [], done: [], project: "", others: [] };
const none: never[] = [];
const tones = [
  ["light", "Light"],
  ["sepia", "Sepia"],
  ["dark", "Dark"],
] as const;
type Look = {
  tone: (typeof tones)[number][0];
  view: "page" | "text";
  size: number;
};
const lookKey = "av-reader";
const sizes = [80, 90, 100, 115, 130, 150, 175, 200];

function group<T extends { page: number }>(items: T[]) {
  const pages = new Map<number, T[]>();
  for (const item of items) {
    const list = pages.get(item.page);
    if (list) list.push(item);
    else pages.set(item.page, [item]);
  }
  return pages;
}

export default function Room({ id }: { id: string }) {
  const { profile, loading, ai: shared } = useWorkspace();
  const owner = profile.id || "guest";
  const [paper, setPaper] = useState<LocalPaper>();
  const [book, setBook] = useState<Book>(blank);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    if (loading) return;
    let live = true;
    async function open() {
      if (shared)
        throw Error("Reading mode works with documents saved in your library.");
      const [p, b] = await Promise.all([
        id ? readPaper(id) : undefined,
        get<Book>("anvyrith:" + id),
      ]);
      if (!live) return;
      if (!p?.passages.length)
        throw Error("This document is not in your library on this device.");
      setBook({ ...blank, ...b });
      setPaper(p);
    }
    open().catch((e) => {
      if (live) setProblem((e as Error).message);
    });
    return () => {
      live = false;
    };
  }, [id, loading, shared]);
  if (paper)
    return <Reading {...{ paper, book, setBook, owner }} key={paper.id} />;
  return (
    <div className="room room-empty" data-tone="dark">
      {problem ? (
        <>
          <h1>Nothing to read yet</h1>
          <p role="alert">{problem}</p>
          <Link href="/docs">Open your library</Link>
        </>
      ) : (
        <p role="status">Opening your document…</p>
      )}
    </div>
  );
}

function Reading({
  paper,
  book,
  setBook,
  owner,
}: {
  paper: LocalPaper;
  book: Book;
  setBook: React.Dispatch<React.SetStateAction<Book>>;
  owner: string;
}) {
  const { cloud } = useWorkspace();
  const isPDF = /\.pdf$/i.test(paper.filename);
  const unit = locationLabel(paper.filename);
  const count = paper.pages || paper.passages.at(-1)?.page || 1;
  const rows = useMemo(() => group(paper.passages), [paper]);
  const saved = useMemo(() => group(book.clips), [book.clips]);
  const ask = useAsk(paper, owner, cloud);

  const [look, setLook] = useState<Look>({
    tone: "light",
    view: "page",
    size: 100,
  });
  const [pdf, setPDF] = useState<PDFDocumentProxy>();
  const [shapes, setShapes] = useState<Size[]>([]);
  const [broken, setBroken] = useState(false);
  const [space, setSpace] = useState(0);
  const [page, setPage] = useState(1);
  const [near, setNear] = useState<[number, number]>([1, 1]);
  const [found, setFound] = useState<Mark>();
  const [selection, setSelection] = useState<Picked>();
  const [pins, setPins] = useState<Evidence[]>(none);
  const [side, setSide] = useState(false);
  const [tab, setTab] = useState<Tab>("ask");
  const scroller = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  // The page at the top edge and how far into it, so nothing moves when the
  // panel opens, the size changes or the device turns.
  const spot = useRef({ page: 1, part: 0 });
  const place = "av-position:" + owner + ":" + paper.id;
  const paged = isPDF && look.view === "page" && !broken;

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(lookKey) || "{}");
      setLook((old) => ({
        tone: tones.some(([t]) => t === stored.tone) ? stored.tone : old.tone,
        view: stored.view === "text" ? "text" : "page",
        size: sizes.includes(stored.size) ? stored.size : 100,
      }));
      localStorage.setItem("av-recent:" + owner, paper.id);
      const last = Number(localStorage.getItem(place));
      if (Number.isInteger(last) && last > 1 && last <= count) {
        spot.current = { page: last, part: 0 };
        setPage(last);
        setNear([last, last]);
      }
    } catch {
      /* Reading works without browser storage. */
    }
  }, [owner, paper.id, place, count]);
  function change(patch: Partial<Look>) {
    const next = { ...look, ...patch };
    setLook(next);
    try {
      localStorage.setItem(lookKey, JSON.stringify(next));
    } catch {}
  }
  useEffect(() => {
    const root = document.documentElement;
    const before = root.classList.contains("day");
    root.classList.toggle("day", look.tone !== "dark");
    return () => void root.classList.toggle("day", before);
  }, [look.tone]);

  useEffect(() => {
    if (!isPDF) return;
    let closed = false;
    let file: PDFDocumentProxy | undefined;
    async function open() {
      file = await loadPDF(await paper.file.arrayBuffer());
      const total = file.numPages;
      const shape = async (n: number) => {
        const { width, height } = (await file!.getPage(n)).getViewport({
          scale: 1,
        });
        return { width, height };
      };
      // Show the reader's page at once, then correct any odd-sized pages.
      const here = await shape(Math.min(spot.current.page, total));
      if (closed) return;
      setShapes(Array(total).fill(here));
      setPDF(file);
      const all = await Promise.all(
        Array.from({ length: total }, (_, i) => shape(i + 1)),
      );
      if (
        !closed &&
        all.some((s) => s.width !== here.width || s.height !== here.height)
      )
        setShapes(all);
    }
    open().catch(() => {
      if (!closed) setBroken(true);
    });
    return () => {
      closed = true;
      void file?.destroy();
    };
  }, [paper, isPDF]);

  useEffect(() => {
    const el = scroller.current!;
    const watch = new ResizeObserver(() => setSpace(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const wide = space >= 700;
  const width = Math.round(
    (Math.min(space - (wide ? 48 : 0), 860) * look.size) / 100,
  );
  const ready = paged ? !!pdf && space > 0 : true;

  const measure = useCallback(() => {
    const el = scroller.current,
      list = column.current?.children;
    if (!el || !list?.length) return;
    const at = (y: number) => {
      let low = 0,
        high = list.length - 1;
      while (low < high) {
        const mid = (low + high + 1) >> 1;
        if ((list[mid] as HTMLElement).offsetTop <= y) low = mid;
        else high = mid - 1;
      }
      return low;
    };
    const top = at(el.scrollTop),
      item = list[top] as HTMLElement;
    spot.current = {
      page: top + 1,
      part: (el.scrollTop - item.offsetTop) / Math.max(1, item.offsetHeight),
    };
    const ended = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
    setPage(
      ended ? list.length : at(el.scrollTop + el.clientHeight * 0.35) + 1,
    );
    const first = top + 1,
      last = at(el.scrollTop + el.clientHeight) + 1;
    setNear((old) =>
      old[0] === first && old[1] === last ? old : [first, last],
    );
  }, []);
  useLayoutEffect(() => {
    const el = scroller.current,
      item = column.current?.children[spot.current.page - 1] as
        HTMLElement | undefined;
    if (!ready || !el || !item) return;
    el.scrollTop = item.offsetTop + spot.current.part * item.offsetHeight;
    measure();
  }, [ready, paged, width, shapes, look.size, measure]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(place, String(page));
    } catch {}
  }, [ready, place, page]);

  function go(n: number) {
    const item = column.current?.children[n - 1] as HTMLElement | undefined;
    if (!item || !scroller.current) {
      // Still opening: open at the page the reader just chose.
      spot.current = { page: n, part: 0 };
      setPage(n);
      setNear([n, n]);
      return;
    }
    scroller.current.scrollTop = item.offsetTop - (wide ? 12 : 0);
  }
  function show(mark: Mark) {
    const [first, last] = near;
    if (mark.page < first || mark.page > last) go(mark.page);
    setFound({ ...mark });
    if (!paints())
      toast.message(unit + " " + mark.page + ": " + mark.quote.slice(0, 160));
  }

  // The selection bar waits until the reader has finished selecting.
  const down = useRef(false);
  useEffect(() => {
    let timer = 0;
    const settle = (wait: number) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!down.current) setSelection(picked());
      }, wait);
    };
    const changed = () => {
      if (window.getSelection()?.isCollapsed) setSelection(undefined);
      settle(250);
    };
    const press = (e: PointerEvent) => {
      down.current = e.pointerType === "mouse";
    };
    const lift = () => {
      down.current = false;
      settle(20);
    };
    const moved = () => {
      setSelection(undefined);
      settle(180);
    };
    const el = scroller.current!;
    document.addEventListener("selectionchange", changed);
    document.addEventListener("pointerdown", press);
    document.addEventListener("pointerup", lift);
    el.addEventListener("scroll", moved, { passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", changed);
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("pointerup", lift);
      el.removeEventListener("scroll", moved);
    };
  }, []);

  const open = useCallback((next: Tab) => {
    setTab(next);
    setSide(true);
  }, []);
  const close = useCallback(() => {
    setSide(false);
    opener.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const typing =
        e.target instanceof Element &&
        e.target.closest("input,textarea,select");
      if (
        e.key === "Escape" &&
        side &&
        !document.querySelector(":popover-open")
      )
        close();
      if (e.key === "/" && !typing) {
        e.preventDefault();
        open("ask");
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>(".room-ask textarea")
            ?.focus({ preventScroll: true }),
        );
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [side, open, close]);

  function save(edit: (b: Book) => Partial<Book>) {
    setBook((old) => ({ ...old, ...edit(old) }));
    update<Book>("anvyrith:" + paper.id, (old) => {
      const b = { ...blank, ...old };
      return { ...b, ...edit(b) };
    }).catch(() =>
      toast.error("Could not save that. Check your connection or storage."),
    );
  }
  function take(action: "explain" | "mark" | "ask") {
    if (!selection) return;
    const pieces = locate(
      rows.get(selection.page) || none,
      selection.quote,
      selection.near,
    );
    if (!pieces.length) {
      toast.error("That text could not be matched. Select a shorter part.");
      return;
    }
    window.getSelection()?.removeAllRanges();
    setSelection(undefined);
    if (action === "mark") {
      const fresh = pieces.map(({ row, start, quote }) => ({
        id: crypto.randomUUID(),
        page: row.page,
        chunk: row.chunk_id,
        start,
        quote,
        comment: "",
      }));
      save((b) => ({
        clips: [
          ...b.clips,
          ...fresh.filter(
            (f) =>
              !b.clips.some(
                (c) =>
                  c.id === f.id ||
                  (c.chunk === f.chunk &&
                    c.start === f.start &&
                    c.quote === f.quote),
              ),
          ),
        ],
      }));
      if (!paints()) toast.success("Saved to Highlights");
      return;
    }
    const chosen = pieces
      .slice(0, 6)
      .map(({ row, quote }: { row: Passage; quote: string }) => ({
        ...row,
        text_snippet: quote,
        doc_id: paper.id,
        filename: paper.filename,
      }));
    open("ask");
    if (action === "ask") {
      setPins(chosen);
      return;
    }
    ask.run({
      question: ask.ai ? "Explain this in simple terms." : "Related lines",
      page: selection.page,
      pins: chosen,
    });
  }

  const plan = book.exam ? pace(book.exam, page, count) : undefined;
  const step = sizes.indexOf(look.size);
  return (
    <div className="room" data-tone={look.tone} data-side={side || undefined}>
      <header className="room-bar">
        <Link className="room-icon" href="/docs" aria-label="Back to library">
          <ArrowLeft size={19} />
        </Link>
        <h1 title={paper.filename}>{paper.filename}</h1>
        <div className="room-pages">
          <button
            className="room-icon"
            aria-label={"Previous " + unit.toLowerCase()}
            disabled={page <= 1}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <select
            aria-label={unit}
            value={page}
            onChange={(e) => go(Number(e.target.value))}
          >
            {Array.from({ length: count }, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </select>
          <span>/ {count}</span>
          <button
            className="room-icon"
            aria-label={"Next " + unit.toLowerCase()}
            disabled={page >= count}
            onClick={() => go(page + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="room-end">
          {plan && (
            <button className="room-days" onClick={() => open("plan")}>
              {plan.days
                ? plan.days + (plan.days === 1 ? " day" : " days") + " to exam"
                : "Exam today"}
            </button>
          )}
          <a
            className="room-studio"
            href={"/chat?doc=" + encodeURIComponent(paper.id)}
            title="Summary, quiz, notes and other study tools"
          >
            Studio
          </a>
          <button
            className="room-icon"
            aria-label="Display"
            popoverTarget="room-look"
          >
            <Type size={18} />
          </button>
          <button
            ref={opener}
            className="room-help"
            aria-expanded={side}
            onClick={() => (side ? close() : open("ask"))}
          >
            <MessageSquareText size={17} /> Ask
          </button>
        </div>
      </header>
      <div className="room-look" id="room-look" popover="auto">
        {isPDF && !broken && (
          <fieldset>
            <legend>Show</legend>
            {(
              [
                ["page", "Original pages"],
                ["text", "Text only"],
              ] as const
            ).map(([view, label]) => (
              <button
                key={view}
                aria-pressed={look.view === view}
                onClick={() => change({ view })}
              >
                {label}
              </button>
            ))}
          </fieldset>
        )}
        <fieldset>
          <legend>Size</legend>
          <button
            aria-label="Smaller"
            disabled={step <= 0}
            onClick={() => change({ size: sizes[step - 1] })}
          >
            <Minus size={16} />
          </button>
          <output>{look.size}%</output>
          <button
            aria-label="Larger"
            disabled={step >= sizes.length - 1}
            onClick={() => change({ size: sizes[step + 1] })}
          >
            <Plus size={16} />
          </button>
        </fieldset>
        <fieldset>
          <legend>Paper</legend>
          {tones.map(([tone, label]) => (
            <button
              key={tone}
              aria-pressed={look.tone === tone}
              onClick={() => change({ tone })}
            >
              {label}
            </button>
          ))}
        </fieldset>
        <a href={"/chat?doc=" + encodeURIComponent(paper.id)}>Open in Studio</a>
      </div>
      <div
        className="room-scroll"
        ref={scroller}
        tabIndex={0}
        role="region"
        aria-label="Document"
        data-view={paged ? "page" : "text"}
        onScroll={measure}
      >
        {!ready && (
          <p className="room-opening" role="status">
            Opening your document…
          </p>
        )}
        <div
          className="room-column"
          ref={column}
          style={
            paged
              ? { width }
              : ({ "--reading": look.size / 100 } as React.CSSProperties)
          }
        >
          {ready &&
            Array.from({ length: count }, (_, i) => {
              const n = i + 1;
              const common = {
                page: n,
                rows: rows.get(n) || none,
                saved: saved.get(n) || none,
                found: found?.page === n ? found : undefined,
              };
              return paged && pdf && shapes[i] ? (
                <PdfSheet
                  key={n}
                  {...common}
                  pdf={pdf}
                  size={shapes[i]}
                  width={width}
                  live={n >= near[0] - 1 && n <= near[1] + 1}
                />
              ) : (
                <TextSheet key={n} {...common} label={unit} />
              );
            })}
        </div>
      </div>
      {side && (
        <Support
          {...{ paper, page, count, unit, cloud, ask, tab, setTab, pins }}
          {...{ book, save, show, close }}
          guest={owner === "guest"}
          unpin={() => setPins(none)}
        />
      )}
      {selection && (
        <div
          className="room-pick"
          role="toolbar"
          aria-label="Selected text"
          style={
            {
              "--x": selection.box.left + selection.box.width / 2 + "px",
              "--y": selection.box.bottom + "px",
            } as React.CSSProperties
          }
          onPointerDown={(e) => e.preventDefault()}
        >
          <button onClick={() => take("explain")} disabled={!!ask.asking}>
            {ask.ai ? "Explain" : "Find related"}
          </button>
          <button onClick={() => take("ask")}>Ask</button>
          <button onClick={() => take("mark")}>
            <Highlighter size={15} /> Highlight
          </button>
        </div>
      )}
    </div>
  );
}
