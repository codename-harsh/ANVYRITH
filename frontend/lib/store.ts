import * as idb from "idb-keyval";
let owner = "";
// A fresh generation also invalidates old requests when A logs out and
// signs in again before the previous request finishes.
let session = new AbortController();
function requireSession(start: AbortController) {
  if (start !== session)
    throw Error("Workspace changed. Reopen your document.");
}
export function scope(id: string) {
  if (owner !== id) {
    queued.clear();
    session.abort();
    session = new AbortController();
  }
  owner = id;
}
export const workspaceSignal = () => session.signal;
export const identity = () => owner || "guest";
export async function request(
  k: string,
  method = "GET",
  body?: BodyInit,
  // Lets a small write finish while the page is closing.
  keepalive = false,
) {
  const start = session;
  const r = await fetch("/api/workspace?k=" + encodeURIComponent(k), {
    method,
    body,
    keepalive,
    headers: { "x-workspace": owner },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.any([start.signal, AbortSignal.timeout(30000)]),
  });
  requireSession(start);
  if (!r.ok)
    throw Error(
      "Cloud workspace unavailable. Check your session or storage quota.",
    );
  return r;
}
const pending = new Map<string, Promise<void>>();
const queued = new Map<string, { value: unknown; done: Promise<void> }>();
function warnOnExit(e: BeforeUnloadEvent) {
  e.preventDefault();
  e.returnValue = true;
}
function enqueue(k: string, fn: () => Promise<void>) {
  const start = session;
  const workspace = owner;
  const key = workspace + "/" + k;
  queued.delete(key);
  const p = (pending.get(key) || Promise.resolve())
    .catch(() => {})
    .then(() => {
      requireSession(start);
      return fn();
    });
  if (!pending.size && typeof window !== "undefined")
    window.addEventListener("beforeunload", warnOnExit);
  pending.set(key, p);
  const clear = () => {
    if (pending.get(key) === p) pending.delete(key);
    if (!pending.size && typeof window !== "undefined")
      window.removeEventListener("beforeunload", warnOnExit);
  };
  p.then(clear, clear);
  return p;
}
export async function get<T>(k: string): Promise<T | undefined> {
  const start = session;
  if (!owner) {
    const value = await idb.get<T>(k);
    requireSession(start);
    return value;
  }
  const workspace = owner;
  await pending.get(workspace + "/" + k);
  requireSession(start);
  const value = await (await request(k)).json();
  requireSession(start);
  return value ?? undefined;
}
export function set(k: string, v: unknown) {
  if (!owner) return idb.set(k, v);
  // Notes and editor drafts are full snapshots. While a PUT is in flight,
  // keep only the latest unsent snapshot. Updates and deletes are barriers.
  const key = owner + "/" + k;
  const draft = queued.get(key);
  if (draft) {
    draft.value = v;
    return draft.done;
  }
  const batch = { value: v, done: Promise.resolve() };
  batch.done = enqueue(k, async () => {
    if (queued.get(key) === batch) queued.delete(key);
    await request(k, "PUT", JSON.stringify(batch.value));
  });
  if (/^(anvyrith|editor):/.test(k) || k === "prefs") queued.set(key, batch);
  return batch.done;
}
export function del(k: string) {
  if (!owner) return idb.del(k);
  return enqueue(k, async () => {
    await request(k, "DELETE");
  });
}
export async function update<T>(k: string, fn: (old: T | undefined) => T) {
  if (!owner) return idb.update(k, fn);
  const start = session;
  return enqueue(k, async () => {
    const old = await (await request(k)).json();
    requireSession(start);
    await request(k, "PUT", JSON.stringify(fn(old ?? undefined)));
  });
}
