import test from "node:test";
import assert from "node:assert/strict";
import { guestGeneration, guestModel, Upstream } from "../lib/guest-model.ts";

const fail = (status) => Object.assign(new Upstream(), { status });
test("busy guest generation tries one alternate and reports the model used", async () => {
  const calls = [];
  const reply = await guestGeneration(async (model) => {
    calls.push(model);
    if (model === guestModel) throw fail(503);
    return "answer";
  }, new AbortController().signal);
  assert.deepEqual(calls, [guestModel, reply.model]);
  assert.notEqual(reply.model, guestModel);
  assert.equal(reply.result, "answer");
});
test("no retries for quota, permissions, cancelled or ambiguous requests", async () => {
  for (const error of [
    fail(429),
    fail(403),
    fail(400),
    new Error("stream"),
    fail(502),
  ]) {
    let count = 0;
    const controller = new AbortController();
    if (error.status === 502) controller.abort();
    await assert.rejects(
      guestGeneration(async () => {
        count++;
        throw error;
      }, controller.signal),
    );
    assert.equal(count, 1);
  }
});
test("second failure ends the generation", async () => {
  let count = 0;
  await assert.rejects(
    guestGeneration(async () => {
      count++;
      throw fail(503);
    }, new AbortController().signal),
  );
  assert.equal(count, 2);
});
