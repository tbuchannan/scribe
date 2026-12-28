import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";
import { assertTestDatabase } from "@/server/config";
import { migrateDatabase } from "@/server/db/migrate";
import { createUsageStore } from "@/server/usage/store";
import { createGateway } from "@/server/ai/gateway";
import { createSearchStore } from "@/server/search/store";
import { createStore } from "@/server/content/store";
import { createApplicationStore } from "@/server/applications/store";
import type { Adapter } from "@/server/ai/provider";

config({ path: ".env", quiet: true });
assertTestDatabase(process.env.TEST_DATABASE_URL ?? "");
const sql = postgres(process.env.TEST_DATABASE_URL!, {
  max: 5,
  onnotice: () => {},
});
const usage = createUsageStore(sql);
let calls = 0;
const adapter: Adapter = {
  async send() {
    calls++;
    return { value: [1, 0, 0], usage: { inputTokens: 5, outputTokens: 0 } };
  },
};
const search = createSearchStore(sql, createGateway(usage, adapter), {
  model: "text-embedding-3-small",
  dimensions: 3,
});
const content = createStore(sql);
const applications = createApplicationStore(sql);
beforeAll(async () => {
  await migrateDatabase(sql);
});
beforeEach(async () => {
  calls = 0;
  await sql`TRUNCATE ai_attempts, ai_settings, embedding_cache, answer_exclusions, career_sources, source_versions, application_questions, approved_answers CASCADE`;
  await usage.configure({ enabled: true, monthlyBudgetMicros: 10000000 });
});
afterAll(async () => {
  await sql.end();
});
it("reuses unchanged text without a paid request and separates dimensions", async () => {
  await search.embed(" Question\r\ntext ", randomUUID(), "query_embedding");
  await usage.configure({ enabled: false, monthlyBudgetMicros: 1 });
  await search.embed("Question\ntext", randomUUID(), "query_embedding");
  expect(calls).toBe(1);
  const other = createSearchStore(sql, createGateway(usage, adapter), {
    model: "text-embedding-3-small",
    dimensions: 2,
  });
  await expect(
    other.embed("Question\ntext", randomUUID(), "query_embedding"),
  ).rejects.toThrow();
});
it("does not duplicate pending work or automatically retry failed refreshes", async () => {
  let release!: () => void;
  const slow = createSearchStore(
    sql,
    createGateway(usage, {
      async send(request, signal) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return adapter.send(request, signal);
      },
    }),
    { model: "text-embedding-3-small", dimensions: 3 },
  );
  const pending = slow.embed("Pending", randomUUID(), "query_embedding");
  while (!release) await new Promise((resolve) => setTimeout(resolve, 5));
  await expect(
    search.embed("Pending", randomUUID(), "query_embedding"),
  ).rejects.toThrow();
  release();
  await pending;
  const failure = createSearchStore(
    sql,
    createGateway(usage, {
      async send() {
        throw new Error("offline");
      },
    }),
    { model: "text-embedding-3-small", dimensions: 3 },
  );
  await expect(
    failure.embed("Changed", randomUUID(), "query_embedding"),
  ).rejects.toThrow();
  await expect(
    search.embed("Changed", randomUUID(), "query_embedding"),
  ).rejects.toThrow();
  expect(calls).toBe(1);
  await search.embed("Changed", randomUUID(), "query_embedding", true);
  expect(calls).toBe(2);
});
it("selects only exact current verified/shared sources, excluding edits and revocations", async () => {
  let source = await content.createSource({
    kind: "accomplishment",
    title: "Reliable services",
    contribution: "Built fault isolation.",
  });
  await expect(search.embedSource(source.id, randomUUID())).rejects.toThrow();
  source = await content.setVerification(source.id, source.revision, true);
  source = await content.setSharing(source.id, source.revision, true);
  await search.embedSource(source.id, randomUUID());
  expect(await search.readyCandidates("career")).toHaveLength(1);
  source = await content.updateSource(source.id, source.revision, {
    ...source.content,
    contribution: "Updated facts",
  });
  expect(await search.readyCandidates("career")).toHaveLength(0);
  source = await content.setVerification(source.id, source.revision, true);
  source = await content.setSharing(source.id, source.revision, true);
  await search.embedSource(source.id, randomUUID());
  await content.setSharing(source.id, source.revision, false);
  expect(await search.readyCandidates("career")).toHaveLength(0);
});
it("uses approved question snapshots, shares a query embedding and honors hiding", async () => {
  let question = await applications.createQuestion(null);
  question = await applications.saveQuestion(question.id, question.revision, {
    text: "What did you build?",
    answer: "Reliable services.",
    constraints: {},
    useJobDescription: false,
  });
  await search.embed(question.text, randomUUID(), "query_embedding");
  expect(await search.readyCandidates("answers")).toHaveLength(0);
  const approved = await applications.approveQuestion(
    question.id,
    question.revision,
  );
  expect(await search.readyCandidates("answers")).toHaveLength(1);
  await applications.saveQuestion(question.id, question.revision, {
    text: "Changed question",
    answer: question.answer,
    constraints: question.constraints,
    useJobDescription: false,
  });
  expect((await search.readyCandidates("answers"))[0].text).toBe(
    "What did you build?",
  );
  expect(calls).toBe(1);
  await search.hideAnswer(approved.id);
  expect(await search.readyCandidates("answers")).toHaveLength(0);
  expect(await applications.listApprovedAnswers()).toHaveLength(0);
});
it("keeps a source edit/delete during dispatch out of current retrieval", async () => {
  let source = await content.createSource({
    kind: "accomplishment",
    title: "Original facts",
  });
  source = await content.setVerification(source.id, source.revision, true);
  source = await content.setSharing(source.id, source.revision, true);
  let release!: () => void;
  const slow = createSearchStore(
    sql,
    createGateway(usage, {
      async send(request, signal) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return adapter.send(request, signal);
      },
    }),
    { model: "text-embedding-3-small", dimensions: 3 },
  );
  const pending = slow.embedSource(source.id, randomUUID());
  while (!release) await new Promise((resolve) => setTimeout(resolve, 5));
  await content.deleteSource(source.id, source.revision);
  release();
  expect(await pending).toEqual({ current: false });
  expect(await search.readyCandidates("career")).toHaveLength(0);
});
it("does not let a duplicate operation corrupt an in-flight cache owner", async () => {
  let release!: () => void;
  const slow = createSearchStore(
    sql,
    createGateway(usage, {
      async send(request, signal) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return adapter.send(request, signal);
      },
    }),
    { model: "text-embedding-3-small", dimensions: 3 },
  );
  const operation = randomUUID();
  const pending = slow.embed("One operation", operation, "query_embedding");
  while (!release) await new Promise((resolve) => setTimeout(resolve, 5));
  await expect(
    search.embed("One operation", operation, "query_embedding"),
  ).rejects.toThrow();
  release();
  await pending;
  await search.embed("One operation", randomUUID(), "query_embedding");
  expect(calls).toBe(1);
});
it("fails closed without pgvector and verifies exact ranking when the extension is installed", async () => {
  await search.embed("Question", randomUUID(), "query_embedding");
  let question = await applications.createQuestion(null);
  question = await applications.saveQuestion(question.id, question.revision, {
    text: "Question",
    answer: "Answer",
    constraints: {},
    useJobDescription: false,
  });
  await applications.approveQuestion(question.id, question.revision);
  const extension =
    await sql`SELECT 1 FROM pg_extension WHERE extname='vector'`;
  if (!extension.length) {
    await expect(search.search("answers", [1, 0, 0], 3, 0.9)).rejects.toThrow(
      "requires pgvector",
    );
  } else {
    const results = await search.search("answers", [1, 0, 0], 3, 0.9);
    expect(results).toHaveLength(1);
    expect(results[0].score).toBeCloseTo(1);
    expect(await search.search("answers", [0, 1, 0], 3, 0.9)).toHaveLength(0);
  }
  await expect(search.search("answers", [1, 0, 0], 3)).rejects.toThrow(
    "reviewed relevance",
  );
});
it("does not dispatch source text revoked while waiting for budget admission", async () => {
  let source = await content.createSource({
    kind: "accomplishment",
    title: "Private after revocation",
  });
  source = await content.setVerification(source.id, source.revision, true);
  source = await content.setSharing(source.id, source.revision, true);
  let release!: () => void;
  const blocker = sql.begin(async (tx) => {
    await tx`SELECT id FROM ai_settings WHERE id=1 FOR UPDATE`;
    await new Promise<void>((resolve) => {
      release = resolve;
    });
  });
  while (!release) await new Promise((resolve) => setTimeout(resolve, 5));
  const pending = search.embedSource(source.id, randomUUID());
  while (
    !(await sql`SELECT 1 FROM embedding_cache WHERE status='pending'`).length
  )
    await new Promise((resolve) => setTimeout(resolve, 5));
  await content.setSharing(source.id, source.revision, false);
  release();
  await blocker;
  await expect(pending).rejects.toThrow();
  expect(calls).toBe(0);
  expect((await usage.summary()).heldMicros).toBe(0);
});
it("commits a guarded dispatch without requiring a second pool connection", async () => {
  let source = await content.createSource({
    kind: "accomplishment",
    title: "Single connection dispatch",
  });
  source = await content.setVerification(source.id, source.revision, true);
  source = await content.setSharing(source.id, source.revision, true);
  const single = postgres(process.env.TEST_DATABASE_URL!, {
    max: 1,
    onnotice: () => {},
  });
  const local = createSearchStore(
    single,
    createGateway(createUsageStore(single), adapter),
    { model: "text-embedding-3-small", dimensions: 3 },
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      local.embedSource(source.id, randomUUID()),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () =>
            reject(new Error("Guarded dispatch exhausted its connection pool")),
          1500,
        );
      }),
    ]);
    expect(calls).toBe(1);
    expect(
      (await single`SELECT jsonb_typeof(rate) AS kind FROM ai_attempts`)[0]
        .kind,
    ).toBe("object");
    expect(
      (
        await single`SELECT jsonb_typeof(embedding) AS kind FROM embedding_cache`
      )[0].kind,
    ).toBe("array");
  } finally {
    clearTimeout(timer);
    await single.end({ timeout: 0 });
  }
});
