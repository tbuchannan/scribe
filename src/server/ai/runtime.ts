import "server-only";
import { getDatabaseClient } from "@/server/db/client";
import { createUsageStore } from "@/server/usage/store";
import { createSearchStore } from "@/server/search/store";
import { createGateway } from "./gateway";
import { createOpenAIAdapter } from "./openai";
import { AppError } from "@/server/errors";

export const liveAiReady = () =>
  process.env.AI_ENABLED === "true" && !!process.env.OPENAI_API_KEY?.trim();
export const getUsageStore = () => createUsageStore(getDatabaseClient());
export function getSearchStore() {
  const client = getDatabaseClient();
  return createSearchStore(
    client,
    createGateway(
      createUsageStore(client),
      createOpenAIAdapter(process.env.OPENAI_API_KEY ?? ""),
      () => {
        if (!liveAiReady())
          throw new AppError(
            "unavailable",
            "Live AI is not configured. Set AI_ENABLED=true and OPENAI_API_KEY in the local .env, then restart. Manual work remains available.",
          );
      },
    ),
  );
}
