import { z } from "zod";
import { getApplicationStore } from "@/server/db/client";
import { masterResumeSchema } from "@/features/content/schema";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    assertLocalMutation(request);
    const body = z
      .strictObject({
        content: masterResumeSchema,
        expectedRevision: z.number().int().positive(),
      })
      .parse(await parseJsonBody(request));
    return getApplicationStore().saveResume(
      z.uuid().parse((await context.params).id),
      body.expectedRevision,
      body.content,
    );
  });
}
