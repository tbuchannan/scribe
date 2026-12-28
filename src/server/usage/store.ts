import "server-only";
import { randomUUID } from "node:crypto";
import type { Sql } from "postgres";
import { z } from "zod";
import {
  cost,
  monthKey,
  type Estimate,
  type Usage,
  usageSchema,
  rateSchema,
} from "@/server/ai/policy";
import { AppError } from "@/server/errors";

const settingsSchema = z.strictObject({
  enabled: z.boolean(),
  monthlyBudgetMicros: z.number().int().min(1).max(1000000000),
});
const requestSchema = z.strictObject({
  operationId: z.uuid(),
  purpose: z.enum([
    "answer",
    "resume",
    "query_embedding",
    "source_embedding",
    "approval_embedding",
    "import_embedding",
  ]),
});
const conflict = () =>
  new AppError(
    "conflict",
    "This AI operation was already dispatched or settled. It will not be replayed.",
  );
export function createUsageStore(client: Sql) {
  async function settings() {
    await client`INSERT INTO ai_settings (id) VALUES (1) ON CONFLICT DO NOTHING`;
    const [row] =
      await client`SELECT enabled, monthly_budget_micros AS "monthlyBudgetMicros" FROM ai_settings WHERE id=1`;
    return settingsSchema.parse(row);
  }
  return {
    settings,
    async configure(input: unknown) {
      const value = settingsSchema.parse(input);
      await settings();
      await client`UPDATE ai_settings SET enabled=${value.enabled}, monthly_budget_micros=${value.monthlyBudgetMicros} WHERE id=1`;
      return value;
    },
    async reserve(
      input: { operationId: string; purpose: string; estimate: Estimate },
      now = new Date(),
    ) {
      const { operationId, purpose } = requestSchema.parse({
        operationId: input.operationId,
        purpose: input.purpose,
      });
      await settings();
      const id = randomUUID();
      await client.begin(async (tx) => {
        const [configuration] =
          await tx`SELECT * FROM ai_settings WHERE id=1 FOR UPDATE`;
        if (!configuration.enabled)
          throw new AppError(
            "unavailable",
            "AI is disabled. Local editing and search remain available.",
          );
        const [existing] =
          await tx`SELECT id FROM ai_attempts WHERE operation_id=${operationId}`;
        if (existing) throw conflict();
        const [totals] =
          await tx`SELECT COALESCE(SUM(CASE WHEN month=${monthKey(now)} THEN COALESCE(cost_micros,0) ELSE 0 END),0)::int AS spent,
          COALESCE(SUM(CASE WHEN status IN ('reserved','dispatched','uncertain') THEN reserved_micros ELSE 0 END),0)::int AS held FROM ai_attempts`;
        if (
          totals.spent + totals.held + input.estimate.reservedMicros >
          configuration.monthly_budget_micros
        )
          throw new AppError(
            "unavailable",
            "Monthly AI budget is exhausted or reserved. Local editing and search remain available.",
          );
        const estimate = input.estimate;
        await tx`INSERT INTO ai_attempts (id,operation_id,purpose,model,rate,month,status,reserved_micros,created_at)
          VALUES (${id},${operationId},${purpose},${estimate.rate.model},${JSON.stringify(estimate.rate)}::text::jsonb,${monthKey(now)},'reserved',${estimate.reservedMicros},${now.toISOString()})`;
      });
      return id;
    },
    async dispatched(id: string, executor: Pick<Sql, "unsafe"> = client) {
      const rows = await executor.unsafe(
        "UPDATE ai_attempts SET status='dispatched' WHERE id=$1 AND status='reserved' RETURNING id",
        [id],
      );
      if (!rows.length) throw conflict();
    },
    async finish(id: string, status: "succeeded" | "failed", usage?: Usage) {
      if (usage) usageSchema.parse(usage);
      await client.begin(async (tx) => {
        const [attempt] =
          await tx`SELECT * FROM ai_attempts WHERE id=${id} FOR UPDATE`;
        // Cancellation/recovery may mark an in-flight attempt uncertain; a real response can settle it.
        if (!attempt || !["dispatched", "uncertain"].includes(attempt.status))
          throw conflict();
        if (!usage) {
          await tx`UPDATE ai_attempts SET status='uncertain', finished_at=now() WHERE id=${id}`;
          return;
        }
        const amount = cost(
          rateSchema.parse(attempt.rate),
          usage.inputTokens,
          usage.outputTokens,
        );
        await tx`UPDATE ai_attempts SET status=${status},cost_micros=${amount},input_tokens=${usage.inputTokens},output_tokens=${usage.outputTokens},finished_at=now() WHERE id=${id}`;
        if (amount > attempt.reserved_micros)
          await tx`UPDATE ai_settings SET enabled=false WHERE id=1`;
      });
    },
    async cancel(id: string) {
      await client`UPDATE ai_attempts SET status=CASE WHEN status='reserved' THEN 'cancelled' ELSE 'uncertain' END,finished_at=now() WHERE id=${id} AND status IN ('reserved','dispatched')`;
    },
    async recover(now = new Date()) {
      // Never replay. A crash between durable dispatch and socket write is still ambiguous.
      await client`UPDATE ai_attempts SET status=CASE WHEN status='reserved' THEN 'cancelled' ELSE 'uncertain' END,finished_at=${now.toISOString()}
        WHERE status IN ('reserved','dispatched') AND created_at < ${new Date(now.getTime() - 120000).toISOString()}`;
    },
    async reconcile(id: string, costMicros: number) {
      z.number().int().nonnegative().max(1000000000).parse(costMicros);
      const rows =
        await client`UPDATE ai_attempts SET status='reconciled',cost_micros=${costMicros},finished_at=now() WHERE id=${id} AND status='uncertain' RETURNING id`;
      if (!rows.length) throw conflict();
    },
    async summary(now = new Date()) {
      const configuration = await settings();
      const attempts =
        await client`SELECT id,operation_id AS "operationId",purpose,model,month,status,reserved_micros AS "reservedMicros",cost_micros AS "costMicros",input_tokens AS "inputTokens",output_tokens AS "outputTokens",created_at AS "createdAt",finished_at AS "finishedAt" FROM ai_attempts ORDER BY created_at DESC,id DESC`;
      const heldMicros = attempts
        .filter((row) =>
          ["reserved", "dispatched", "uncertain"].includes(row.status),
        )
        .reduce((sum, row) => sum + row.reservedMicros, 0);
      const spentMicros = attempts
        .filter((row) => row.month === monthKey(now))
        .reduce((sum, row) => sum + (row.costMicros ?? 0), 0);
      return {
        ...configuration,
        month: monthKey(now),
        heldMicros,
        spentMicros,
        attempts,
      };
    },
  };
}
