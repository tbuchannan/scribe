import { z } from "zod";
import { getStore } from "@/server/db/client";
import { masterResumeSchema } from "@/features/content/schema";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export const dynamic = "force-dynamic";
export async function GET() {
  return handle(() => getStore().getMaster());
}
export async function PUT(request: Request) {
  return handle(async () => {
    assertLocalMutation(request);
    const body = z
      .strictObject({
        expectedRevision: z.number().int().positive(),
        content: masterResumeSchema,
      })
      .parse(await parseJsonBody(request));
    return getStore().saveMaster(body.expectedRevision, body.content);
  });
}
