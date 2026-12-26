import test from "node:test";
import assert from "node:assert/strict";
import {
  BEATS,
  DIVE,
  SHEETS,
  beatOpacity,
  camera,
  counter,
  sheetsLeft,
  shots,
} from "../components/pile/timeline.ts";

const steps = Array.from({ length: 1001 }, (_, i) => i / 1000);

test("the counter falls from the whole pile to one page, then one line", () => {
  assert.deepEqual(counter(0), ["412", "pages in the pile"]);
  assert.deepEqual(counter(0.6), ["1", "page left"]);
  assert.deepEqual(counter(1), ["1", "line that answers it"]);
  let last = SHEETS;
  for (const p of steps) {
    const left = sheetsLeft(p);
    assert.ok(left <= last && left >= 1, "never climbs at " + p);
    last = left;
  }
});

test("only one text stop can be read at a time", () => {
  for (const p of steps)
    assert.ok(BEATS.filter((_, i) => beatOpacity(i, p) > 0).length <= 1);
  assert.equal(beatOpacity(0, 0), 1);
  assert.equal(beatOpacity(BEATS.length - 1, 1), 1);
});

for (const phone of [false, true])
  test(`the ${phone ? "phone" : "laptop"} camera moves without jumps`, () => {
    const list = shots(phone, { x: 0, z: 0 });
    let last = camera(0, list).pos;
    for (const p of steps) {
      const { pos } = camera(p, list);
      assert.ok(pos.every(Number.isFinite));
      assert.ok(pos[1] > 0.5, "stays above the desk");
      assert.ok(
        Math.hypot(...pos.map((v, i) => v - last[i])) < 0.75,
        "jump at " + p,
      );
      last = pos;
    }
    // The dive must meet the shots on either side of it.
    for (const edge of DIVE)
      assert.ok(
        Math.abs(
          camera(edge - 1e-6, list).pos[1] - camera(edge + 1e-6, list).pos[1],
        ) < 0.01,
      );
  });
