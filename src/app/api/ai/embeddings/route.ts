import { z } from "zod";
import { getSearchStore } from "@/server/ai/runtime";
import {
  getApplicationStore,
  getDatabaseClient,
  getStore,
} from "@/server/db/client";
import { careerEmbeddingText } from "@/server/search/store";
import { AppError } from "@/server/errors";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

const inputSchema = z.strictObject({
  kind: z.enum(["source", "question", "approved"]),
  id: z.uuid(),
  operationId: z.uuid(),
  allowExternal: z.literal(true),
  expectedRevision: z.number().int().positive().optional(),
  retry: z.boolean().default(false),
});
export async function POST(request: Request) {
  return handle(async () => {
    assertLocalMutation(request);
    const input = inputSchema.parse(await parseJsonBody(request));
    const search = getSearchStore();
    if (input.kind === "source") {
      if (!input.expectedRevision)
        throw new AppError(
          "validation",
          "Review the current source before sharing.",
        );
      return search.embedSource(
        input.id,
        input.operationId,
        input.retry,
        input.expectedRevision,
      );
    }
    let text: string;
    if (input.kind === "question") {
      const question = await getApplicationStore().getQuestion(input.id);
      if (question.revision !== input.expectedRevision)
        throw new AppError(
          "conflict",
          "Question changed. Save and review the current version before sharing.",
        );
      text = question.text;
    } else {
      const sql = getDatabaseClient();
      const [answer] =
        await sql`SELECT question_text FROM approved_answers a WHERE id=${input.id} AND NOT EXISTS (SELECT 1 FROM answer_exclusions x WHERE x.answer_id=a.id)`;
      if (!answer)
        throw new AppError("not_found", "Approved answer not found.");
      text = answer.question_text;
    }
    await search.embed(
      text,
      input.operationId,
      input.kind === "question" ? "query_embedding" : "approval_embedding",
      input.retry,
    );
    return { cached: true };
  });
}
export async function GET(request: Request) {
  return handle(async () => {
    const url = new URL(request.url);
    const kind = z
      .enum(["source", "approved"])
      .parse(url.searchParams.get("kind"));
    const id = z.uuid().parse(url.searchParams.get("id"));
    if (kind === "source") {
      const source = await getStore().getSource(id);
      if (!source.verified || !source.shareable)
        throw new AppError(
          "validation",
          "Verify and allow sharing before embedding.",
        );
      return {
        text: careerEmbeddingText(source.content),
        revision: source.revision,
      };
    }
    const sql = getDatabaseClient();
    const [answer] =
      await sql`SELECT question_text FROM approved_answers a WHERE id=${id} AND NOT EXISTS (SELECT 1 FROM answer_exclusions x WHERE x.answer_id=a.id)`;
    if (!answer) throw new AppError("not_found", "Approved answer not found.");
    return { text: answer.question_text };
  });
}
