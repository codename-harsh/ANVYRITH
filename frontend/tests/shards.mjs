import { test } from "node:test";
import assert from "node:assert/strict";
import { fall, mesh } from "../lib/shards.ts";

// Repeatable numbers, so a failure can be reproduced.
function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const inside = ([x, y], points) => {
  let hit = false;
  points.forEach(([x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1)
      hit = !hit;
  });
  return hit;
};

test("the pieces cover the whole screen, wherever it is tapped", () => {
  for (const [x, y] of [
    [640, 400],
    [3, 3],
    [1279, 799],
    [200, 790],
  ]) {
    const shards = mesh(x, y, 1280, 800, seeded(7));
    for (let px = 5; px < 1280; px += 53)
      for (let py = 5; py < 800; py += 47)
        assert.ok(
          shards.some((s) => inside([px, py], s.points)),
          `gap at ${px},${py} for a tap at ${x},${y}`,
        );
  }
});

test("every piece starts in place and is gone at the end", () => {
  const shards = mesh(640, 400, 1280, 800, seeded(7));
  const reach = Math.max(...shards.map((s) => s.distance));
  for (const s of shards) {
    const first = fall(s, reach, 0),
      end = fall(s, reach, 1);
    assert.ok(!first.x && !first.y && !first.turn && first.alpha === 1);
    assert.ok(end.alpha <= 0.0001 && end.y > 800);
  }
});
