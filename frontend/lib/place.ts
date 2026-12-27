import { identity, request } from "./store.ts";

// Where the reader is in a document. Each document has its own small record, so
// turning pages never rewrites the notes that another device may be editing.
export type Place = { page: number; at: number };
const spot = (id: string) => "av-position:" + identity() + ":" + id;
const recent = () => "av-recent:" + identity();
const cloud = () => identity() !== "guest";

function valid(v: unknown): Place | undefined {
  const { page, at } = (v || {}) as Place;
  return Number.isInteger(page) && page > 0 && Number.isFinite(at)
    ? { page, at }
    : undefined;
}
function here(id: string) {
  try {
    const v = JSON.parse(localStorage.getItem(spot(id)) || "null");
    // Earlier versions stored only the page number.
    return valid(typeof v === "number" ? { page: v, at: 0 } : v);
  } catch {
    return undefined;
  }
}
function keep(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* Reading works without browser storage. */
  }
}
const later = (a?: Place, b?: Place) => (!a || (b && b.at > a.at) ? b : a);

/** The page to open: the latest one read on any device. */
export async function readPlace(id: string) {
  let there: Place | undefined;
  if (cloud())
    try {
      there = valid(await (await request("place:" + id)).json());
    } catch {
      /* Offline: continue from this browser's own record. */
    }
  const place = later(here(id), there);
  if (place) keep(spot(id), JSON.stringify(place));
  return place?.page || 1;
}

/** The document read last on any device, and the page reached in each one. */
export async function lastPlace(ids: string[]) {
  let all: Record<string, unknown> = {};
  if (cloud())
    try {
      all = await (await request("places")).json();
    } catch {}
  const mine = Math.max(0, ...ids.map((id) => here(id)?.at || 0));
  let best: { id: string; at: number } | undefined;
  for (const id of ids) {
    const at = valid(all[id])?.at || 0;
    if (at > (best?.at ?? mine)) best = { id, at };
  }
  let opened: string | null = null;
  try {
    opened = localStorage.getItem(recent());
  } catch {}
  return {
    id: best?.id || ids.find((id) => id === opened),
    page: (id: string) => later(here(id), valid(all[id]))?.page || 1,
  };
}

let timer: ReturnType<typeof setTimeout> | undefined;
let waiting: { owner: string; id: string; place: Place } | undefined;
function send() {
  clearTimeout(timer);
  const last = waiting;
  waiting = undefined;
  if (last?.owner === identity())
    // A lost update is harmless: this browser has it and the next page retries.
    request("place:" + last.id, "PUT", JSON.stringify(last.place), true).catch(
      () => {},
    );
}
if (typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") send();
  });

export function savePlace(id: string, page: number) {
  keep(recent(), id);
  // Opening a document is not reading on. Without this check, a device that
  // could not reach the cloud would replace a later page with its older one.
  if ((here(id)?.page || 1) === page) return;
  const place = { page, at: Date.now() };
  keep(spot(id), JSON.stringify(place));
  if (!cloud()) return;
  if (waiting && waiting.id !== id) send();
  waiting = { owner: identity(), id, place };
  clearTimeout(timer);
  timer = setTimeout(send, 1500);
}

export async function forgetPlace(id: string) {
  if (waiting?.id === id) waiting = undefined;
  try {
    localStorage.removeItem(spot(id));
    if (localStorage.getItem(recent()) === id)
      localStorage.removeItem(recent());
  } catch {}
  if (cloud()) await request("place:" + id, "DELETE");
}
