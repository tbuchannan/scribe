import { z } from "zod";
import { getApplicationStore } from "@/server/db/client";
import { handle } from "@/server/http";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handle(async () =>
    getApplicationStore().listApprovedAnswers(
      z
        .string()
        .max(1000)
        .parse(new URL(request.url).searchParams.get("search") ?? ""),
    ),
  );
}
