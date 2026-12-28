import { expect, it } from "vitest";
import {
  quote,
  cost,
  monthKey,
  embeddingIdentity,
  embeddingText,
  rates,
} from "@/server/ai/policy";

it("rounds USD micro-units upward and rejects unpriced/unbounded models", () => {
  expect(cost(rates["text-embedding-3-small"], 1, 0)).toBe(1);
  expect(cost(rates["gpt-6-luna"], 1000000, 1000000)).toBe(625000);
  expect(() => quote("unknown", "hello", 100)).toThrow();
  expect(() => quote("constructor", "hello", 0)).toThrow();
  expect(() => quote("gpt-6-luna", "hello", 0)).toThrow();
  expect(() => quote("text-embedding-3-small", "a".repeat(8193), 0)).toThrow();
  expect(quote("gpt-6-luna", "🌍", 100).inputTokens).toBe(1028);
});
it("uses UTC calendar months and exact model/dimension/preprocessing identities", () => {
  expect(monthKey(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
  expect(monthKey(new Date("2026-12-31T23:59:59Z"))).toBe("2026-12");
  expect(embeddingText(" a\r\nb ")).toBe("a\nb");
  expect(embeddingIdentity(" a\r\nb ", "m", 3)).toBe(
    embeddingIdentity("a\nb", "m", 3),
  );
  expect(embeddingIdentity("a  b", "m", 3)).not.toBe(
    embeddingIdentity("a b", "m", 3),
  );
  expect(embeddingIdentity("a", "m", 3)).not.toBe(
    embeddingIdentity("a", "m", 4),
  );
});
