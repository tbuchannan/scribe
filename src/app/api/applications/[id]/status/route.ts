import { z } from "zod";
import { getApplicationStore } from "@/server/db/client";
import { statuses } from "@/features/applications/schema";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    assertLocalMutation(request);
    const body = z
      .strictObject({
        status: z.enum(statuses),
        expectedRevision: z.number().int().positive(),
      })
      .parse(await parseJsonBody(request));
    return getApplicationStore().transitionApplication(
      z.uuid().parse((await context.params).id),
      body.expectedRevision,
      body.status,
    );
  });
}
