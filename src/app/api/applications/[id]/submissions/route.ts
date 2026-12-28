import { z } from "zod";
import { getApplicationStore } from "@/server/db/client";
import { handle } from "@/server/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handle(async () =>
    getApplicationStore().listSubmissions(
      z.uuid().parse((await context.params).id),
    ),
  );
}
