import { z } from "zod";
import { getStore } from "@/server/db/client";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    assertLocalMutation(request);
    const id = z.uuid().parse((await context.params).id);
    const body = z
      .discriminatedUnion("action", [
        z.strictObject({
          action: z.literal("verify"),
          expectedRevision: z.number().int().positive(),
          value: z.boolean(),
        }),
        z.strictObject({
          action: z.literal("share"),
          expectedRevision: z.number().int().positive(),
          value: z.boolean(),
        }),
      ])
      .parse(await parseJsonBody(request));
    const store = getStore();
    return body.action === "verify"
      ? store.setVerification(id, body.expectedRevision, body.value)
      : store.setSharing(id, body.expectedRevision, body.value);
  });
}
