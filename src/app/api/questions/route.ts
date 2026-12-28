import { z } from "zod";
import { getApplicationStore } from "@/server/db/client";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handle(async () =>
    getApplicationStore().listQuestions(
      z
        .uuid()
        .nullable()
        .parse(new URL(request.url).searchParams.get("applicationId")),
    ),
  );
}
export async function POST(request: Request) {
  return handle(async () => {
    assertLocalMutation(request);
    const body = z
      .strictObject({ applicationId: z.uuid().nullable() })
      .parse(await parseJsonBody(request));
    return getApplicationStore().createQuestion(body.applicationId);
  }, 201);
}
