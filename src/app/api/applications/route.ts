import { z } from "zod";
import { getApplicationStore } from "@/server/db/client";
import { applicationSchema, statuses } from "@/features/applications/schema";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handle(async () => {
    const url = new URL(request.url);
    return getApplicationStore().listApplications(
      z
        .string()
        .max(1000)
        .parse(url.searchParams.get("search") ?? ""),
      z
        .enum(["all", ...statuses])
        .parse(url.searchParams.get("status") ?? "all"),
    );
  });
}
export async function POST(request: Request) {
  return handle(async () => {
    assertLocalMutation(request);
    const body = z
      .strictObject({
        content: applicationSchema,
        allowDuplicate: z.boolean().default(false),
      })
      .parse(await parseJsonBody(request));
    return getApplicationStore().createApplication(
      body.content,
      body.allowDuplicate,
    );
  }, 201);
}
