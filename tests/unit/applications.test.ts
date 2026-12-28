import { expect, it } from "vitest";
import {
  normalizeDuplicateText,
  questionSchema,
  approvalViolations,
  transitionAllowed,
} from "@/features/applications/schema";

it("normalizes duplicate input without conflating different roles or wildcard characters", () => {
  expect(normalizeDuplicateText("  ACME\n  Software ")).toBe("acme software");
  expect(normalizeDuplicateText("ＡＣＭＥ")).toBe("acme");
  expect(normalizeDuplicateText("100%_role")).toBe("100%_role");
});
it("accepts unfinished question drafts, but validates optional constraints", () => {
  expect(
    questionSchema.safeParse({ text: "", answer: "", constraints: {} }).success,
  ).toBe(true);
  expect(
    questionSchema.safeParse({
      text: "Question",
      answer: "",
      constraints: { words: 0 },
    }).success,
  ).toBe(false);
});
it("enforces limits on manual approval using Unicode code points", () => {
  expect(
    approvalViolations({
      text: "Why?",
      answer: "Hello 👋",
      constraints: { characters: 7 },
    }),
  ).toEqual([]);
  expect(
    approvalViolations({
      text: "Why?",
      answer: "One two three. Four!",
      constraints: { words: 3, sentences: 1 },
    }),
  ).toHaveLength(2);
  expect(
    approvalViolations({ text: "", answer: "", constraints: {} }),
  ).toHaveLength(2);
});
it("requires archived applications to reopen as Draft before resubmission", () => {
  expect(transitionAllowed("Draft", "Submitted")).toBe(true);
  expect(transitionAllowed("Submitted", "Draft")).toBe(true);
  expect(transitionAllowed("Archived", "Submitted")).toBe(false);
});
