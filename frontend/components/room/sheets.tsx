"use client";
import { memo, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Passage } from "@/lib/library";
import { pdfjs } from "@/lib/imports";
import { paint, rangeOf, type Mark } from "./marks";

export type Size = { width: number; height: number };
type Common = {
  page: number;
  rows: Passage[];
  saved: Mark[];
  found?: Mark;
};

// Each jump scrolls once, even if its page is drawn again later.
const shown = new WeakSet<Mark>();

// Paints saved marks, and brings the line behind a citation into view.
function useMarks(
  holder: React.RefObject<HTMLElement | null>,
  ready: boolean,
  { rows, saved, found }: Common,
) {
  useEffect(() => {
    const el = holder.current;
    if (!ready || !el || !saved.length) return;
    return paint(
      "saved",
      saved.flatMap((m) => rangeOf(el, rows, m) ?? []),
    );
  }, [holder, ready, rows, saved]);
  useEffect(() => {
    const el = holder.current;
    if (!ready || !el || !found) return;
    const range = rangeOf(el, rows, found);
    if (!range) return;
    const scroller = el.closest(".room-scroll");
    if (scroller && !shown.has(found))
      scroller.scrollTop +=
        range.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top -
        scroller.clientHeight * 0.25;
    shown.add(found);
    return paint("found", [range]);
  }, [holder, ready, rows, found]);
}

export const PdfSheet = memo(function PdfSheet({
  pdf,
  size,
  width,
  live,
  ...common
}: Common & {
  pdf: PDFDocumentProxy;
  size: Size;
  width: number;
  live: boolean;
}) {
  const { page } = common;
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, fail] = useState(false);
  const scale = width / size.width;

  useEffect(() => {
    const target = canvas.current;
    if (!live || !target) return;
    let task: { cancel: () => void } | undefined,
      closed = false;
    async function draw() {
      const p = await pdf.getPage(page);
      if (closed || !target) return;
      // Sharp on dense screens, but never more pixels than a phone can hold.
      const area = size.width * size.height;
      const viewport = p.getViewport({
        scale: Math.min(
          scale * Math.min(window.devicePixelRatio || 1, 2),
          Math.sqrt(5000000 / area),
        ),
      });
      // Draw aside, then swap, so zooming never shows a blank page.
      const next = document.createElement("canvas");
      next.width = viewport.width;
      next.height = viewport.height;
      const render = p.render({ canvas: next, viewport });
      task = render;
      await render.promise;
      if (closed) return;
      target.width = next.width;
      target.height = next.height;
      target.getContext("2d")?.drawImage(next, 0, 0);
      fail(false);
    }
    draw().catch(() => {
      if (!closed) fail(true);
    });
    return () => {
      closed = true;
      task?.cancel();
    };
  }, [pdf, page, live, scale, size]);

  useEffect(() => {
    const holder = layer.current;
    if (!live || !holder) return;
    let text: { cancel: () => void } | undefined,
      closed = false;
    async function write() {
      const [{ TextLayer }, p] = await Promise.all([
        pdfjs(),
        pdf.getPage(page),
      ]);
      const content = await p.getTextContent();
      if (closed || !holder) return;
      const task = new TextLayer({
        textContentSource: content,
        container: holder,
        viewport: p.getViewport({ scale: 1 }),
      });
      text = task;
      await task.render();
      if (closed) return;
      // Catches drags over blank paper, which would otherwise select the
      // rest of the page.
      const end = document.createElement("div");
      end.className = "sheet-end";
      holder.append(end);
      setReady(true);
    }
    write().catch(() => {
      /* The page is still readable without selectable text. */
    });
    const drawn = canvas.current;
    return () => {
      closed = true;
      text?.cancel();
      holder.replaceChildren();
      setReady(false);
      if (drawn) drawn.width = drawn.height = 0;
    };
  }, [pdf, page, live]);

  useMarks(layer, ready, common);
  return (
    <div
      className="sheet"
      data-sheet={page}
      role="region"
      aria-label={"Page " + page}
      style={
        {
          width,
          height: Math.round(size.height * scale),
          "--total-scale-factor": scale,
        } as React.CSSProperties
      }
    >
      <canvas ref={canvas} width={0} height={0} aria-hidden />
      <div
        className="sheet-text"
        data-text={page}
        ref={layer}
        onPointerDown={(e) => {
          const el = e.currentTarget;
          el.dataset.selecting = "";
          window.addEventListener(
            "pointerup",
            () => delete el.dataset.selecting,
            { once: true },
          );
        }}
      />
      {failed && (
        <p className="sheet-note" role="alert">
          Page {page} could not be drawn. Switch to Text in the display menu.
        </p>
      )}
    </div>
  );
});

export const TextSheet = memo(function TextSheet({
  label,
  ...common
}: Common & { label: string }) {
  const { page, rows } = common;
  const body = useRef<HTMLDivElement>(null);
  useMarks(body, true, common);
  return (
    <article className="sheet-flow" data-sheet={page}>
      <small>
        {label} {page}
      </small>
      <div data-text={page} ref={body}>
        {rows.length ? (
          rows.map((p) => (
            <p key={p.chunk_id} dir="auto">
              {p.text_snippet}
            </p>
          ))
        ) : (
          <p className="sheet-empty">No text on this page.</p>
        )}
      </div>
    </article>
  );
});
