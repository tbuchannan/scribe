import { z } from "zod";
import { getStore } from "@/server/db/client";
import { careerContentSchema } from "@/features/content/schema";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

type Context = { params: Promise<{ id: string }> };
export async function PUT(request: Request, context: Context) {
  return handle(async () => {
    assertLocalMutation(request);
    const id = z.uuid().parse((await context.params).id);
    const body = z
      .strictObject({
        expectedRevision: z.number().int().positive(),
        content: careerContentSchema,
      })
      .parse(await parseJsonBody(request));
    return getStore().updateSource(id, body.expectedRevision, body.content);
  });
}
export async function DELETE(request: Request, context: Context) {
  return handle(async () => {
    assertLocalMutation(request);
    const id = z.uuid().parse((await context.params).id);
    const body = z
      .strictObject({ expectedRevision: z.number().int().positive() })
      .parse(await parseJsonBody(request));
    await getStore().deleteSource(id, body.expectedRevision);
    return { deleted: true };
  });
}
