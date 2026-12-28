import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";
import { assertTestDatabase } from "@/server/config";
import { migrateDatabase } from "@/server/db/migrate";
import { createUsageStore } from "@/server/usage/store";
import { quote } from "@/server/ai/policy";

config({ path: ".env", quiet: true });
assertTestDatabase(process.env.TEST_DATABASE_URL ?? "");
const sql = postgres(process.env.TEST_DATABASE_URL!, {
  max: 5,
  onnotice: () => {},
});
const store = createUsageStore(sql);
const estimate = quote("gpt-6-luna", "hello", 100);
const request = () => ({
  operationId: randomUUID(),
  purpose: "answer",
  estimate,
});
beforeAll(async () => {
  await migrateDatabase(sql);
});
beforeEach(async () => {
  await sql`TRUNCATE ai_attempts, ai_settings`;
  await store.settings();
  await store.configure({
    enabled: true,
    monthlyBudgetMicros: estimate.reservedMicros,
  });
});
afterAll(async () => {
  await sql.end();
});

it("serializes requests competing for the last budget and never replays an operation", async () => {
  const input = request();
  const results = await Promise.allSettled([
    store.reserve(input),
    store.reserve(request()),
  ]);
  expect(
    results.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  await expect(store.reserve(input)).rejects.toThrow();
  expect((await store.summary()).heldMicros).toBe(estimate.reservedMicros);
});
it("keeps uncertain cost across restart/month rollover and explicit budget reductions", async () => {
  const input = request();
  const id = await store.reserve(input, new Date("2026-12-31T23:59:59Z"));
  await store.dispatched(id);
  await store.recover(new Date("2027-01-01T00:10:00Z"));
  const restarted = createUsageStore(sql);
  expect((await restarted.summary()).attempts[0].status).toBe("uncertain");
  await expect(
    restarted.reserve(request(), new Date("2027-01-01T00:00:00Z")),
  ).rejects.toThrow();
  await restarted.configure({ enabled: true, monthlyBudgetMicros: 1 });
  await expect(restarted.reserve(request())).rejects.toThrow();
  await restarted.reconcile(id, 1);
  expect((await restarted.summary()).heldMicros).toBe(0);
});
it("reconciles known usage once and preserves cost for invalid output", async () => {
  const id = await store.reserve(request());
  await store.dispatched(id);
  await store.finish(id, "failed", { inputTokens: 10, outputTokens: 5 });
  const summary = await store.summary();
  expect(summary.heldMicros).toBe(0);
  expect(summary.spentMicros).toBe(4);
  await expect(
    store.finish(id, "succeeded", { inputTokens: 0, outputTokens: 0 }),
  ).rejects.toThrow();
});
it("cancels before dispatch for free but retains a hold after dispatch", async () => {
  const first = await store.reserve(request());
  await store.cancel(first);
  expect((await store.summary()).heldMicros).toBe(0);
  const second = await store.reserve(request());
  await store.dispatched(second);
  await store.cancel(second);
  expect((await store.summary()).heldMicros).toBe(estimate.reservedMicros);
  await expect(store.dispatched(second)).rejects.toThrow();
});
