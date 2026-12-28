import { afterEach, expect, it, vi } from "vitest";
import { DraftSaver } from "@/lib/draft-saver";

afterEach(() => vi.useRealTimers());
it("serializes edits made during an in-flight save using the returned revision", async () => {
  vi.useFakeTimers();
  let complete!: (value: { revision: number }) => void;
  const calls: { text: string; revision: number }[] = [];
  const saver = new DraftSaver<string>(
    "original",
    1,
    async (text: string, revision: number) => {
      calls.push({ text, revision });
      if (calls.length === 1)
        return new Promise<{ revision: number }>((resolve) => {
          complete = resolve;
        });
      return { revision: 3 };
    },
  );
  saver.edit("first");
  await vi.advanceTimersByTimeAsync(600);
  saver.edit("latest");
  await vi.advanceTimersByTimeAsync(600);
  expect(calls).toEqual([{ text: "first", revision: 1 }]);
  complete({ revision: 2 });
  await vi.advanceTimersByTimeAsync(600);
  expect(calls).toEqual([
    { text: "first", revision: 1 },
    { text: "latest", revision: 2 },
  ]);
  expect(saver.snapshot().status).toBe("saved");
  saver.dispose();
});
it("keeps failed input and stops automatic retries until explicitly retried", async () => {
  vi.useFakeTimers();
  let attempts = 0;
  const saver = new DraftSaver<string>("old", 1, async () => {
    attempts++;
    if (attempts === 1) throw new Error("Offline");
    return { revision: 2 };
  });
  saver.edit("draft");
  await vi.advanceTimersByTimeAsync(600);
  expect(saver.snapshot()).toMatchObject({ status: "error", error: "Offline" });
  saver.edit("newer draft");
  await vi.advanceTimersByTimeAsync(5000);
  expect(attempts).toBe(1);
  await saver.retry();
  expect(attempts).toBe(2);
  expect(saver.snapshot().status).toBe("saved");
  saver.dispose();
});
