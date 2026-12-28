import { z } from "zod";
import { getUsageStore } from "@/server/ai/runtime";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export async function POST(request: Request) {
  return handle(async () => {
    assertLocalMutation(request);
    const input = z
      .strictObject({
        attemptId: z.uuid(),
        costMicros: z.number().int().nonnegative().max(1000000000),
        confirmation: z.literal("checked-provider-billing"),
      })
      .parse(await parseJsonBody(request));
    await getUsageStore().reconcile(input.attemptId, input.costMicros);
    return { reconciled: true };
  });
}
