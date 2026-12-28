import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { AppError } from "@/server/errors";

export const rateSchema = z.strictObject({
  version: z.literal("2026-12-28"),
  model: z.string(),
  kind: z.enum(["embedding", "generation"]),
  inputMicrosPerMillion: z.number().int().nonnegative(),
  outputMicrosPerMillion: z.number().int().nonnegative(),
});
export type Rate = z.infer<typeof rateSchema>;
// Standard short-context rates. Reserve cache-write pricing; do not assume discounts.
export const rates: Record<string, Rate> = {
  "gpt-6-luna": {
    version: "2026-12-28",
    model: "gpt-6-luna",
    kind: "generation",
    inputMicrosPerMillion: 125000,
    outputMicrosPerMillion: 500000,
  },
  "text-embedding-3-small": {
    version: "2026-12-28",
    model: "text-embedding-3-small",
    kind: "embedding",
    inputMicrosPerMillion: 20000,
    outputMicrosPerMillion: 0,
  },
};
export const usageSchema = z.strictObject({
  inputTokens: z.number().int().nonnegative().max(10000000),
  outputTokens: z.number().int().nonnegative().max(10000000),
});
export type Usage = z.infer<typeof usageSchema>;
export function cost(rate: Rate, inputTokens: number, outputTokens: number) {
  usageSchema.parse({ inputTokens, outputTokens });
  return Math.ceil(
    (inputTokens * rate.inputMicrosPerMillion +
      outputTokens * rate.outputMicrosPerMillion) /
      1000000,
  );
}
export function quote(model: string, input: string, maxOutputTokens: number) {
  const rate = Object.hasOwn(rates, model) ? rates[model] : undefined;
  if (!rate)
    throw new AppError("validation", "This model has no verified rate card.");
  const bytes = Buffer.byteLength(input, "utf8");
  const generation = rate.kind === "generation";
  if (
    !bytes ||
    bytes > (generation ? 24000 : 8000) ||
    !Number.isInteger(maxOutputTokens) ||
    (generation
      ? maxOutputTokens < 1 || maxOutputTokens > 4096
      : maxOutputTokens !== 0)
  )
    throw new AppError(
      "validation",
      "AI input or output exceeds the bounded request limits.",
    );
  const inputTokens = bytes + (generation ? 1024 : 0);
  return {
    rate,
    inputTokens,
    maxOutputTokens,
    reservedMicros: cost(rate, inputTokens, maxOutputTokens),
  };
}
export type Estimate = ReturnType<typeof quote>;
export const monthKey = (now = new Date()) => now.toISOString().slice(0, 7);
export const embeddingText = (text: string) =>
  text.replace(/\r\n?/g, "\n").trim();
export const embeddingIdentity = (
  text: string,
  model: string,
  dimensions: number,
) =>
  createHash("sha256")
    .update(JSON.stringify([1, model, dimensions, embeddingText(text)]))
    .digest("hex");
