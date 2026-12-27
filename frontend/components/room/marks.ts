import type { Passage } from "@/lib/library";
import { nearest, offsetOnPage, squeeze } from "@/lib/locate";

export type Mark = {
  page: number;
  chunk: string;
  start: number;
  quote: string;
};

// Marks are painted with the CSS Custom Highlight API, so the text the reader
// selects from is never split into extra elements.
export const paints = () =>
  typeof Highlight !== "undefined" && !!CSS.highlights;
function layer(name: string) {
  let set = CSS.highlights.get(name);
  if (!set) CSS.highlights.set(name, (set = new Highlight()));
  return set;
}

export function paint(name: "saved" | "found", ranges: Range[]) {
  if (!paints()) return () => {};
  const set = layer("av-" + name);
  ranges.forEach((r) => set.add(r));
  return () => ranges.forEach((r) => set.delete(r));
}

// Finds a saved quote in what is on screen, ignoring how it is spaced there.
export function rangeOf(holder: Element, rows: Passage[], mark: Mark) {
  const needle = squeeze(mark.quote);
  const from = nearest(
    squeeze(holder.textContent || ""),
    needle,
    offsetOnPage(rows, mark.chunk, mark.start),
  );
  if (from < 0) return;
  const range = document.createRange();
  const walk = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
  let seen = 0;
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const text = node.nodeValue || "";
    for (let i = 0; i < text.length; i++) {
      if (/\s/.test(text[i])) continue;
      if (seen === from) range.setStart(node, i);
      if (++seen === from + needle.length) {
        range.setEnd(node, i + 1);
        return range;
      }
    }
  }
}

export type Picked = {
  page: number;
  quote: string;
  near: number;
  box: DOMRect;
};

// The current selection, cut to the page it starts on.
export function picked(): Picked | undefined {
  const s = window.getSelection();
  if (!s?.rangeCount || s.isCollapsed) return;
  const range = s.getRangeAt(0).cloneRange();
  const node = range.startContainer;
  const holder = (
    node instanceof Element ? node : node.parentElement
  )?.closest<HTMLElement>("[data-text]");
  if (!holder) return;
  if (!holder.contains(range.endContainer))
    range.setEnd(holder, holder.childNodes.length);
  const quote = range.toString();
  if (!quote.trim()) return;
  const before = document.createRange();
  before.selectNodeContents(holder);
  before.setEnd(range.startContainer, range.startOffset);
  return {
    page: Number(holder.dataset.text),
    quote,
    near: squeeze(before.toString()).length,
    box: range.getBoundingClientRect(),
  };
}
