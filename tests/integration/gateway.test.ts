import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";
import { z } from "zod";
import { assertTestDatabase } from "@/server/config";
import { migrateDatabase } from "@/server/db/migrate";
import { createUsageStore } from "@/server/usage/store";
import { createGateway } from "@/server/ai/gateway";
import {
  ProviderError,
  type Adapter,
  type AiRequest,
} from "@/server/ai/provider";

config({ path: ".env", quiet: true });
assertTestDatabase(process.env.TEST_DATABASE_URL ?? "");
const sql = postgres(process.env.TEST_DATABASE_URL!, {
  max: 5,
  onnotice: () => {},
});
const store = createUsageStore(sql);
const input = (): AiRequest => ({
  operationId: randomUUID(),
  purpose: "answer",
  model: "gpt-6-luna",
  input: "Only use verified facts.",
  maxOutputTokens: 100,
});
beforeAll(async () => {
  await migrateDatabase(sql);
});
beforeEach(async () => {
  await sql`TRUNCATE ai_attempts, ai_settings`;
  await store.configure({ enabled: true, monthlyBudgetMicros: 10000000 });
});
afterAll(async () => {
  await sql.end();
});
const valid: Adapter = {
  async send() {
    return {
      value: { text: "Draft" },
      usage: { inputTokens: 5, outputTokens: 2 },
    };
  },
};
it("meters a fake adapter once and never retains input/output in the usage ledger", async () => {
  const gateway = createGateway(store, valid);
  const request = input();
  expect(
    await gateway.run(request, z.strictObject({ text: z.string() })),
  ).toEqual({ text: "Draft" });
  await expect(gateway.run(request, z.unknown())).rejects.toThrow();
  const [attempt] = await sql`SELECT * FROM ai_attempts`;
  expect(attempt.status).toBe("succeeded");
  expect(JSON.stringify(attempt)).not.toContain(request.input);
  expect(JSON.stringify(attempt)).not.toContain("Draft");
});
it("charges known usage for malformed output and retains unknown provider outcomes", async () => {
  const malformed = createGateway(store, valid);
  await expect(
    malformed.run(input(), z.strictObject({ answer: z.string() })),
  ).rejects.toThrow();
  expect((await store.summary()).attempts[0].status).toBe("failed");
  const uncertain = createGateway(store, {
    async send() {
      throw new Error("sensitive provider body");
    },
  });
  await expect(uncertain.run(input(), z.unknown())).rejects.toThrow(
    "AI request failed",
  );
  expect((await store.summary()).attempts[0].status).toBe("uncertain");
});
it("settles an explicit rejection without charge and prevents pre-dispatch cancellation", async () => {
  let sends = 0;
  const gateway = createGateway(store, {
    async send() {
      sends++;
      throw new ProviderError({ inputTokens: 0, outputTokens: 0 });
    },
  });
  await expect(gateway.run(input(), z.unknown())).rejects.toThrow();
  expect((await store.summary()).heldMicros).toBe(0);
  const abort = new AbortController();
  abort.abort();
  await expect(
    gateway.run(input(), z.unknown(), abort.signal),
  ).rejects.toThrow();
  expect(sends).toBe(1);
});
