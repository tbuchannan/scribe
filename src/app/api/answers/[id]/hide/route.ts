import { z } from "zod";
import { getSearchStore } from "@/server/ai/runtime";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    assertLocalMutation(request);
    z.strictObject({ hide: z.literal(true) }).parse(
      await parseJsonBody(request),
    );
    await getSearchStore().hideAnswer(
      z.uuid().parse((await context.params).id),
    );
    return { hidden: true };
  });
}
