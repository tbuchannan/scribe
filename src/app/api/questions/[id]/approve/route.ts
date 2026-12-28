import { z } from "zod";
import { getApplicationStore } from "@/server/db/client";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    assertLocalMutation(request);
    const body = z
      .strictObject({ expectedRevision: z.number().int().positive() })
      .parse(await parseJsonBody(request));
    return getApplicationStore().approveQuestion(
      z.uuid().parse((await context.params).id),
      body.expectedRevision,
    );
  }, 201);
}
