import { test } from "node:test";
import assert from "node:assert/strict";
import { daysUntil, pace } from "../lib/pace.ts";

const now = new Date(2026, 11, 27, 23, 50);

test("days count calendar dates, not hours", () => {
  assert.equal(daysUntil("2026-12-28", now), 1);
  assert.equal(daysUntil("2027-01-06", now), 10);
  assert.equal(daysUntil("soon", now), undefined);
});

test("the daily share covers every page left before the exam", () => {
  assert.deepEqual(pace("2027-01-06", 1, 95, now), {
    days: 10,
    left: 95,
    daily: 10,
  });
  assert.equal(pace("2026-12-27", 90, 95, now).daily, 6);
  assert.equal(pace("2026-12-01", 1, 95, now), undefined);
});
