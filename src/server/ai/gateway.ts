import "server-only";
import type { z } from "zod";
import type { Sql } from "postgres";
import { quote } from "./policy";
import { ProviderError, type Adapter, type AiRequest } from "./provider";
import type { createUsageStore } from "@/server/usage/store";
import { AppError } from "@/server/errors";

export type DispatchGuard = (
  commitDispatch: (executor?: Pick<Sql, "unsafe">) => Promise<void>,
) => Promise<void>;

export function createGateway(
  store: ReturnType<typeof createUsageStore>,
  adapter: Adapter,
  assertReady: () => void = () => {},
) {
  return {
    async run<T>(
      request: AiRequest,
      schema: z.ZodType<T>,
      signal?: AbortSignal,
      guard?: DispatchGuard,
    ): Promise<T> {
      const estimate = quote(
        request.model,
        request.input,
        request.maxOutputTokens,
      );
      assertReady();
      const id = await store.reserve({
        operationId: request.operationId,
        purpose: request.purpose,
        estimate,
      });
      if (signal?.aborted) {
        await store.cancel(id);
        throw new AppError(
          "unavailable",
          "AI request cancelled before dispatch.",
        );
      }
      // Once this transition commits, every unknown outcome retains the reservation.
      try {
        if (guard) await guard((executor) => store.dispatched(id, executor));
        else await store.dispatched(id);
      } catch (error) {
        await store.cancel(id);
        throw error;
      }
      let response: Awaited<ReturnType<Adapter["send"]>>;
      try {
        response = await adapter.send(request, signal);
      } catch (error) {
        await store.finish(
          id,
          "failed",
          error instanceof ProviderError ? error.usage : undefined,
        );
        throw new AppError(
          "unavailable",
          "AI request failed. Check usage before retrying; uncertain charges remain reserved.",
        );
      }
      const result = schema.safeParse(response.value);
      await store.finish(
        id,
        result.success ? "succeeded" : "failed",
        response.usage,
      );
      if (!result.success)
        throw new AppError(
          "validation",
          "AI returned an invalid result. Your existing work is preserved.",
        );
      if (!response.usage)
        throw new AppError(
          "unavailable",
          "AI usage is unknown; cost remains reserved. Your existing work is preserved.",
        );
      return result.data;
    },
  };
}
