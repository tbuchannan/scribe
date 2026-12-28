import { expect, it } from "vitest";
import { createOpenAIAdapter } from "@/server/ai/openai";

it("uses bounded server-only Responses requests with no retries, tools or storage", async () => {
  let sent: Record<string, unknown> = {};
  let headers: Headers | undefined;
  const adapter = createOpenAIAdapter("test-key", async (_url, init) => {
    sent = JSON.parse(init!.body as string);
    headers = new Headers(init!.headers);
    return Response.json({
      status: "completed",
      usage: { input_tokens: 4, output_tokens: 2 },
      output: [
        { type: "reasoning" },
        {
          type: "message",
          content: [{ type: "output_text", text: '{"answer":"ok"}' }],
        },
      ],
    });
  });
  const result = await adapter.send({
    operationId: "id",
    purpose: "answer",
    model: "gpt-6-luna",
    input: "minimal input",
    maxOutputTokens: 100,
  });
  expect(result.value).toEqual({ answer: "ok" });
  expect(sent).toMatchObject({
    store: false,
    max_output_tokens: 100,
    service_tier: "default",
    reasoning: { effort: "none" },
  });
  expect(sent.tools).toBeUndefined();
  expect(headers!.get("authorization")).toBe("Bearer test-key");
});
it("does not expose error bodies or retry unknown failures", async () => {
  let calls = 0;
  const adapter = createOpenAIAdapter("test-key", async () => {
    calls++;
    return new Response("private data", { status: 500 });
  });
  await expect(
    adapter.send({
      operationId: "id",
      purpose: "answer",
      model: "gpt-6-luna",
      input: "text",
      maxOutputTokens: 100,
    }),
  ).rejects.toThrow("AI provider request failed");
  expect(calls).toBe(1);
});
it("preserves known embedding usage when the provider returns malformed data", async () => {
  const adapter = createOpenAIAdapter("test-key", async () =>
    Response.json({
      model: "text-embedding-3-small",
      usage: { prompt_tokens: 12 },
      data: [],
    }),
  );
  await expect(
    adapter.send({
      operationId: "id",
      purpose: "query_embedding",
      model: "text-embedding-3-small",
      input: "text",
      maxOutputTokens: 0,
    }),
  ).rejects.toMatchObject({ usage: { inputTokens: 12, outputTokens: 0 } });
});
