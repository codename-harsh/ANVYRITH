import { test } from "node:test";
import assert from "node:assert/strict";
import { limiter } from "../lib/limiter.ts";

test("a caller is stopped after the limit and let back in a minute later", () => {
  let now = 0;
  const limited = limiter(() => now);
  assert.deepEqual(
    [1, 2, 3].map(() => limited("ip:a", 2)),
    [false, false, true],
  );
  assert.equal(limited("ip:b", 2), false);
  now = 60000;
  assert.equal(limited("ip:a", 2), false);
});
