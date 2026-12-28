import { z } from "zod";
import { getApplicationStore } from "@/server/db/client";
import { applicationSchema } from "@/features/applications/schema";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  return handle(async () =>
    getApplicationStore().getApplication(
      z.uuid().parse((await context.params).id),
    ),
  );
}
export async function PUT(request: Request, context: Context) {
  return handle(async () => {
    assertLocalMutation(request);
    const body = z
      .strictObject({
        content: applicationSchema,
        expectedRevision: z.number().int().positive(),
      })
      .parse(await parseJsonBody(request));
    return getApplicationStore().updateApplication(
      z.uuid().parse((await context.params).id),
      body.expectedRevision,
      body.content,
    );
  });
}
