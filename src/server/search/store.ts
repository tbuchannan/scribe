import "server-only";
import type { Sql } from "postgres";
import { z } from "zod";
import { embeddingIdentity, embeddingText } from "@/server/ai/policy";
import type { createGateway, DispatchGuard } from "@/server/ai/gateway";
import { AppError } from "@/server/errors";

type Space = { model: string; dimensions: number };
type Candidate = {
  id: string;
  text: string;
  identity: string;
  answer?: string;
  versionId?: string;
  revision?: number;
};
type Corpus = "career" | "answers";
type Executor = Pick<Sql, "unsafe">;
// Contact, dates, employer identity and URL are intentionally absent.
export function careerEmbeddingText(content: Record<string, unknown>): string {
  return [
    "title",
    "description",
    "situation",
    "contribution",
    "decisions",
    "outcome",
    "technologies",
    "themes",
  ]
    .map((key) => `${key}: ${String(content[key] ?? "")}`)
    .join("\n");
}
export function createSearchStore(
  client: Sql,
  gateway: ReturnType<typeof createGateway>,
  space: Space = { model: "text-embedding-3-small", dimensions: 1536 },
) {
  z.number().int().min(1).max(1536).parse(space.dimensions);
  const identity = (text: string) =>
    embeddingIdentity(text, space.model, space.dimensions);
  const vectorSchema = z
    .array(z.number().finite())
    .length(space.dimensions)
    .refine(
      (values) => values.some((value) => value !== 0),
      "Embedding cannot be a zero vector.",
    );
  async function candidates(
    executor: Executor,
    corpus: Corpus,
    lock = false,
  ): Promise<Candidate[]> {
    const rows =
      corpus === "career"
        ? await executor.unsafe(
            `SELECT s.id,s.revision,s.current_version_id AS "versionId",v.content FROM career_sources s JOIN source_versions v ON v.id=s.current_version_id WHERE s.deleted_at IS NULL AND s.verified AND s.shareable ${lock ? "FOR SHARE OF s" : ""}`,
          )
        : await executor.unsafe(
            "SELECT a.id,a.question_text AS text,a.answer FROM approved_answers a WHERE NOT EXISTS (SELECT 1 FROM answer_exclusions x WHERE x.answer_id=a.id)",
          );
    return rows.map((row) => {
      const text =
        corpus === "career"
          ? careerEmbeddingText(row.content)
          : (row.text as string);
      return {
        id: row.id,
        text,
        identity: identity(text),
        ...(row.answer ? { answer: row.answer } : {}),
        ...(row.versionId
          ? { versionId: row.versionId, revision: row.revision }
          : {}),
      };
    });
  }
  async function embed(
    text: string,
    operationId: string,
    purpose: "query_embedding" | "source_embedding" | "approval_embedding",
    retry = false,
    guard?: DispatchGuard,
  ) {
    z.uuid().parse(operationId);
    const processed = embeddingText(text);
    const key = identity(processed);
    const cached = await client.begin(async (tx) => {
      const inserted =
        await tx`INSERT INTO embedding_cache (identity,model,dimensions,status,operation_id) VALUES (${key},${space.model},${space.dimensions},'pending',${operationId}) ON CONFLICT DO NOTHING RETURNING identity`;
      const [row] =
        await tx`SELECT * FROM embedding_cache WHERE identity=${key} FOR UPDATE`;
      if (row.status === "current") return vectorSchema.parse(row.embedding);
      if (!inserted.length && row.operation_id === operationId)
        throw new AppError(
          "conflict",
          "This embedding operation already exists. It will not be replayed.",
        );
      if (row.operation_id !== operationId) {
        const expired =
          new Date(row.updated_at).getTime() < Date.now() - 120000;
        if (!retry || (row.status === "pending" && !expired))
          throw new AppError(
            "conflict",
            row.status === "pending"
              ? "This embedding is pending. It will not be dispatched twice."
              : "Embedding refresh failed. Retry explicitly to make another paid attempt.",
          );
        await tx`UPDATE embedding_cache SET operation_id=${operationId},status='pending',embedding=NULL,updated_at=now() WHERE identity=${key}`;
      } else if (row.status !== "pending")
        throw new AppError("conflict", "Use a new operation ID to retry.");
      return null;
    });
    if (cached) return cached;
    try {
      const vector = await gateway.run(
        {
          operationId,
          purpose,
          model: space.model,
          input: processed,
          dimensions: space.dimensions,
          maxOutputTokens: 0,
        },
        vectorSchema,
        undefined,
        guard,
      );
      const rows =
        await client`UPDATE embedding_cache SET status='current',embedding=${JSON.stringify(vector)}::text::jsonb,updated_at=now() WHERE identity=${key} AND operation_id=${operationId} AND status='pending' RETURNING identity`;
      if (!rows.length)
        throw new AppError(
          "conflict",
          "A newer embedding refresh owns this result.",
        );
      return vector;
    } catch (error) {
      await client`UPDATE embedding_cache SET status='failed',embedding=NULL,updated_at=now() WHERE identity=${key} AND operation_id=${operationId} AND status='pending'`;
      throw error;
    }
  }
  return {
    embed,
    async embedSource(
      id: string,
      operationId: string,
      retry = false,
      expectedRevision?: number,
    ) {
      const source = (await candidates(client, "career")).find(
        (row) => row.id === id,
      );
      if (!source)
        throw new AppError(
          "validation",
          "Verify this source and allow external sharing before embedding it.",
        );
      if (
        expectedRevision !== undefined &&
        source.revision !== expectedRevision
      )
        throw new AppError(
          "conflict",
          "Source changed. Review the current payload before sharing it.",
        );
      await embed(
        source.text,
        operationId,
        "source_embedding",
        retry,
        async (commitDispatch) => {
          await client.begin(async (tx) => {
            const [current] =
              await tx`SELECT revision FROM career_sources WHERE id=${id} AND revision=${source.revision!} AND verified AND shareable AND deleted_at IS NULL FOR SHARE`;
            if (!current)
              throw new AppError(
                "conflict",
                "Source eligibility changed before dispatch. Review it again before sharing.",
              );
            // Permission mutations take a conflicting row lock. Their commit is ordered
            // either before this eligibility check or after durable dispatch.
            await commitDispatch(tx as unknown as Sql);
          });
        },
      );
      return {
        current: (await candidates(client, "career")).some(
          (row) => row.id === id && row.identity === source.identity,
        ),
      };
    },
    async readyCandidates(corpus: Corpus) {
      const active = await candidates(client, corpus);
      if (!active.length) return [];
      const current =
        await client`SELECT identity FROM embedding_cache WHERE status='current' AND model=${space.model} AND dimensions=${space.dimensions} AND preprocessing=1`;
      const keys = new Set(current.map((row) => row.identity));
      return active.filter((row) => keys.has(row.identity));
    },
    async hideAnswer(id: string) {
      z.uuid().parse(id);
      await client`INSERT INTO answer_exclusions (answer_id) VALUES (${id}) ON CONFLICT DO NOTHING`;
    },
    async search(
      corpus: Corpus,
      queryVector: number[],
      limit: number,
      minimumScore?: number,
    ) {
      vectorSchema.parse(queryVector);
      z.number().int().min(1).max(20).parse(limit);
      if (corpus === "answers" && minimumScore === undefined)
        throw new AppError(
          "unavailable",
          "Semantic answer search needs a reviewed relevance evaluation. Use free local text search.",
        );
      if (minimumScore !== undefined)
        z.number().min(-1).max(1).parse(minimumScore);
      const extension =
        await client`SELECT 1 FROM pg_extension WHERE extname='vector'`;
      if (!extension.length)
        throw new AppError(
          "unavailable",
          "Semantic search requires pgvector. Local text search remains available.",
        );
      return client.begin(async (tx) => {
        const active = await candidates(tx as unknown as Sql, corpus, true);
        if (!active.length) return [];
        // Cache storage is portable JSON; exact cosine computation runs in pgvector.
        const matches =
          await tx`SELECT c.id,1-(e.embedding::text::vector <=> ${JSON.stringify(queryVector)}::vector) AS score
          FROM jsonb_to_recordset(${JSON.stringify(active.map((row) => ({ id: row.id, identity: row.identity })))}::text::jsonb) AS c(id text,identity text)
          JOIN embedding_cache e ON e.identity=c.identity WHERE e.status='current' AND e.model=${space.model} AND e.dimensions=${space.dimensions} AND e.preprocessing=1
          ORDER BY score DESC,c.id`;
        const seen = new Set<string>();
        return matches
          .filter((row) => row.score >= (minimumScore ?? -1))
          .flatMap((row) => {
            const candidate = active.find((item) => item.id === row.id)!;
            if (seen.has(candidate.identity)) return [];
            seen.add(candidate.identity);
            return [{ ...candidate, score: row.score as number }];
          })
          .slice(0, limit);
      });
    },
  };
}
