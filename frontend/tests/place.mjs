import assert from "node:assert/strict";
import test from "node:test";
import { scope } from "../lib/store.ts";
import { forgetPlace, lastPlace, readPlace, savePlace } from "../lib/place.ts";

// One cloud, and a separate browser storage for each device.
function world(t, owner = "reader") {
  const cloud = new Map();
  const calls = [];
  const state = { offline: false };
  const use = (disk) =>
    (globalThis.localStorage = {
      getItem: (k) => disk.get(k) ?? null,
      setItem: (k, v) => void disk.set(k, v),
      removeItem: (k) => void disk.delete(k),
    });
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1e12 });
  t.mock.method(globalThis, "fetch", async (url, { method, body }) => {
    if (state.offline) throw Error("offline");
    const k = new URL(url, "https://x").searchParams.get("k");
    calls.push(method + " " + k);
    if (method === "PUT") cloud.set(k, JSON.parse(body));
    if (method === "DELETE") cloud.delete(k);
    if (k === "places")
      return Response.json(
        Object.fromEntries([...cloud].map(([n, v]) => [n.slice(6), v])),
      );
    return Response.json(cloud.get(k) ?? null);
  });
  scope(owner);
  t.after(() => {
    scope("");
    delete globalThis.localStorage;
  });
  return { cloud, calls, state, use, later: (ms) => t.mock.timers.tick(ms) };
}

test("another device opens at the page read last", async (t) => {
  const { cloud, use, later } = world(t);
  const laptop = new Map(),
    phone = new Map();
  use(laptop);
  assert.equal(await readPlace("a"), 1);
  for (const page of [2, 3, 40]) savePlace("a", page);
  assert.equal(cloud.size, 0, "a quick scroll is one write, not three");
  later(1500);
  assert.equal(cloud.get("place:a").page, 40);
  use(phone);
  assert.equal(await readPlace("a"), 40);
  later(5000);
  savePlace("a", 12);
  later(1500);
  use(laptop);
  assert.equal(await readPlace("a"), 12, "going back counts as reading too");
});

test("opening a document does not overwrite a later page", async (t) => {
  const { cloud, calls, state, use, later } = world(t);
  cloud.set("place:a", { page: 40, at: 1e12 + 1 });
  use(new Map([["av-position:reader:a", "5"]]));
  state.offline = true;
  const page = await readPlace("a");
  assert.equal(page, 5, "offline uses this browser's record");
  state.offline = false;
  savePlace("a", page);
  later(5000);
  assert.deepEqual(calls, []);
  assert.equal(await readPlace("a"), 40);
});

test("a page read offline is kept and wins when it is newer", async (t) => {
  const { cloud, state, use, later } = world(t);
  cloud.set("place:a", { page: 3, at: 1e12 - 1 });
  use(new Map());
  state.offline = true;
  savePlace("a", 9);
  later(1500);
  state.offline = false;
  assert.equal(await readPlace("a"), 9);
});

test("changing documents or accounts sends each page to the right place", async (t) => {
  const { cloud, use, later } = world(t);
  use(new Map());
  savePlace("a", 7);
  savePlace("b", 4);
  later(1500);
  assert.equal(cloud.get("place:a").page, 7);
  assert.equal(cloud.get("place:b").page, 4);
  savePlace("a", 8);
  scope("someone-else");
  later(1500);
  assert.equal(cloud.get("place:a").page, 7);
});

test("continue reading picks the latest document on any device", async (t) => {
  const { cloud, use, later } = world(t);
  use(new Map());
  savePlace("a", 7);
  later(1500);
  assert.equal((await lastPlace(["a", "b"])).id, "a");
  cloud.set("place:b", { page: 40, at: Date.now() });
  const last = await lastPlace(["a", "b"]);
  assert.equal(last.id, "b");
  assert.equal(last.page("b"), 40);
  assert.equal((await lastPlace(["a"])).id, "a", "deleted files are ignored");
});

test("guests stay on the device and removal clears both records", async (t) => {
  const { cloud, calls, use, later } = world(t, "");
  const disk = new Map();
  use(disk);
  savePlace("a", 7);
  later(1500);
  assert.equal(await readPlace("a"), 7);
  assert.deepEqual(calls, []);
  scope("reader");
  savePlace("a", 8);
  later(1500);
  savePlace("a", 9);
  await forgetPlace("a");
  later(1500);
  assert.equal(cloud.size, 0);
  assert.equal(await readPlace("a"), 1);
});

test("damaged records fall back to the first page", async (t) => {
  const { cloud, use } = world(t);
  use(new Map([["av-position:reader:a", "{oops"]]));
  cloud.set("place:a", { page: -3, at: "x" });
  assert.equal(await readPlace("a"), 1);
});
