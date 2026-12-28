import { z } from "zod";
import { getUsageStore, liveAiReady } from "@/server/ai/runtime";
import { rates } from "@/server/ai/policy";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export const dynamic = "force-dynamic";
export async function GET() {
  return handle(async () => {
    const usage = getUsageStore();
    await usage.recover();
    return {
      ...(await usage.summary()),
      liveReady: liveAiReady(),
      rates: Object.values(rates),
      timezone: "UTC",
    };
  });
}
export async function PATCH(request: Request) {
  return handle(async () => {
    assertLocalMutation(request);
    const input = z
      .strictObject({
        enabled: z.boolean(),
        monthlyBudgetMicros: z.number().int().min(1).max(1000000000),
      })
      .parse(await parseJsonBody(request));
    return getUsageStore().configure(input);
  });
}
