import "server-only";
import { z } from "zod";
import { ProviderError, type Adapter } from "./provider";
import { quote, type Usage } from "./policy";

const token = z.number().int().nonnegative().max(10000000);
const embeddingResponse = z.object({
  model: z.string(),
  usage: z.object({ prompt_tokens: token }),
  data: z
    .array(
      z.object({ index: z.number(), embedding: z.array(z.number().finite()) }),
    )
    .length(1),
});
const generationResponse = z.object({
  status: z.string(),
  usage: z.object({ input_tokens: token, output_tokens: token }),
  output: z.array(
    z.object({
      type: z.string(),
      content: z
        .array(z.object({ type: z.string(), text: z.string().optional() }))
        .optional(),
    }),
  ),
});

// This is the only production module with a provider network transport. No SDK auto-retry.
export function createOpenAIAdapter(
  key: string,
  transport: typeof fetch = fetch,
): Adapter {
  return {
    async send(request, signal) {
      const estimate = quote(
        request.model,
        request.input,
        request.maxOutputTokens,
      );
      const embedding = estimate.rate.kind === "embedding";
      const body = embedding
        ? {
            model: request.model,
            input: request.input,
            dimensions: request.dimensions ?? 1536,
            encoding_format: "float",
          }
        : {
            model: request.model,
            input: request.input,
            max_output_tokens: request.maxOutputTokens,
            reasoning: { effort: "none" },
            store: false,
            service_tier: "default",
            text: { format: { type: "json_object" } },
          };
      let response: Response;
      try {
        response = await transport(
          `https://api.openai.com/v1/${embedding ? "embeddings" : "responses"}`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${key}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
            signal: signal
              ? AbortSignal.any([signal, AbortSignal.timeout(60000)])
              : AbortSignal.timeout(60000),
            redirect: "error",
            cache: "no-store",
          },
        );
      } catch {
        throw new ProviderError();
      }
      if (!response.ok) {
        // Only definitive pre-execution rejection statuses release the reservation.
        throw new ProviderError(
          [400, 401, 403, 404, 422, 429].includes(response.status)
            ? { inputTokens: 0, outputTokens: 0 }
            : undefined,
        );
      }
      let raw: unknown;
      try {
        raw = await response.json();
      } catch {
        throw new ProviderError();
      }
      if (embedding) {
        const known = z
          .object({ usage: z.object({ prompt_tokens: token }) })
          .safeParse(raw);
        const usage = known.success
          ? { inputTokens: known.data.usage.prompt_tokens, outputTokens: 0 }
          : undefined;
        const result = embeddingResponse.safeParse(raw);
        if (!result.success) throw new ProviderError(usage);
        if (
          result.data.model !== request.model ||
          result.data.data[0].index !== 0
        )
          throw new ProviderError(usage);
        return { value: result.data.data[0].embedding, usage };
      }
      const known = z
        .object({
          usage: z.object({ input_tokens: token, output_tokens: token }),
        })
        .safeParse(raw);
      const usage: Usage | undefined = known.success
        ? {
            inputTokens: known.data.usage.input_tokens,
            outputTokens: known.data.usage.output_tokens,
          }
        : undefined;
      const result = generationResponse.safeParse(raw);
      if (!result.success || result.data.status !== "completed")
        throw new ProviderError(usage);
      const text = result.data.output
        .filter((item) => item.type === "message")
        .flatMap((item) => item.content ?? [])
        .filter((item) => item.type === "output_text")
        .map((item) => item.text ?? "")
        .join("");
      try {
        return { value: JSON.parse(text), usage };
      } catch {
        throw new ProviderError(usage);
      }
    },
  };
}
