import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";
import { migrateDatabase } from "@/server/db/migrate";
import { createStore } from "@/server/content/store";
import { blankResume } from "@/features/content/schema";
import { assertTestDatabase } from "@/server/config";

config({ path: ".env", quiet: true });
const url = process.env.TEST_DATABASE_URL ?? "";
assertTestDatabase(url);
const sql = postgres(url, { max: 4, connect_timeout: 3, onnotice: () => {} });
const store = createStore(sql);

beforeAll(async () => {
  await migrateDatabase(sql);
});
beforeEach(async () => {
  await sql`TRUNCATE content_snapshots, source_versions, career_sources, master_resumes CASCADE`;
});
afterAll(async () => {
  await sql.end();
});

describe("durable source versions and safe context", () => {
  it("creates unverified/local-only sources and shares only after explicit verification and consent", async () => {
    const source = await store.createSource({
      kind: "accomplishment",
      title: "Deployment checks",
      contribution: "Added checks",
      outcome: "",
    });
    expect(source).toMatchObject({
      revision: 1,
      verified: false,
      shareable: false,
    });
    expect(await store.externalContext([source.id])).toEqual([]);
    await store.setVerification(source.id, 1, true);
    expect(await store.externalContext([source.id])).toEqual([]);
    await store.setSharing(source.id, 2, true);
    expect(await store.externalContext([source.id])).toEqual([
      {
        sourceId: source.id,
        versionId: source.versionId,
        content: {
          kind: "accomplishment",
          title: "Deployment checks",
          contribution: "Added checks",
          outcome: "",
          situation: "",
          decisions: "",
          technologies: "",
          themes: "",
          organization: "",
          startDate: "",
          endDate: "",
          url: "",
          description: "",
        },
      },
    ]);
  });

  it("editing creates a version and resets verification/sharing without altering historical text", async () => {
    const source = await store.createSource({
      kind: "skill",
      title: "TypeScript",
    });
    await store.setVerification(source.id, 1, true);
    await store.setSharing(source.id, 2, true);
    const changed = await store.updateSource(source.id, 3, {
      kind: "skill",
      title: "SQL",
    });
    expect(changed).toMatchObject({
      revision: 4,
      verified: false,
      shareable: false,
      content: { title: "SQL" },
    });
    const versions = await store.sourceHistory(source.id);
    expect(versions.map((v) => v.content.title)).toEqual(["TypeScript", "SQL"]);
    expect(await store.externalContext([source.id])).toEqual([]);
  });

  it("accepts only one concurrent mutation and rejects stale verification", async () => {
    const source = await store.createSource({
      kind: "role",
      title: "Engineer",
      organization: "Example",
    });
    const results = await Promise.allSettled([
      store.updateSource(source.id, 1, {
        kind: "role",
        title: "Senior Engineer",
      }),
      store.updateSource(source.id, 1, {
        kind: "role",
        title: "Staff Engineer",
      }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    await expect(
      store.setVerification(source.id, 1, true),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("validates relationships and blocks deleting a role that still owns active accomplishments", async () => {
    const role = await store.createSource({ kind: "role", title: "Engineer" });
    const child = await store.createSource({
      kind: "accomplishment",
      title: "Checks",
      parentId: role.id,
    });
    await expect(store.deleteSource(role.id, 1)).rejects.toMatchObject({
      code: "validation",
    });
    expect(await store.listSources()).toHaveLength(2);
    await store.deleteSource(child.id, 1);
    await store.deleteSource(role.id, 1);
    expect(await store.listSources()).toEqual([]);
    await expect(
      store.createSource({
        kind: "accomplishment",
        title: "Orphan",
        parentId: role.id,
      }),
    ).rejects.toMatchObject({ code: "validation" });
  });

  it("logical deletion excludes context but preserves snapshots and source history", async () => {
    const source = await store.createSource({
      kind: "project",
      title: "Original project",
    });
    const snapshot = await store.createSnapshot({
      schemaVersion: 1,
      resume: blankResume(),
      evidence: [
        {
          sourceId: source.id,
          versionId: source.versionId,
          text: "Original project",
        },
      ],
    });
    await store.deleteSource(source.id, 1);
    expect(await store.externalContext([source.id])).toEqual([]);
    expect(await store.readSnapshot(snapshot.id)).toEqual(snapshot);
    expect((await store.sourceHistory(source.id))[0].content.title).toBe(
      "Original project",
    );
    await expect(
      sql`UPDATE content_snapshots SET content = '{}' WHERE id = ${snapshot.id}`,
    ).rejects.toThrow();
  });
});

describe("master résumé", () => {
  it("is a singleton, survives a separate connection and preserves old snapshots", async () => {
    const initial = await store.getMaster();
    expect(initial.revision).toBe(1);
    const snapshot = await store.createSnapshot({
      schemaVersion: 1,
      resume: initial.content,
      evidence: [],
    });
    const content = { ...initial.content, name: "Renée Example" };
    await store.saveMaster(1, content);
    await expect(
      store.saveMaster(1, { ...content, name: "Stale" }),
    ).rejects.toMatchObject({ code: "conflict" });
    const another = postgres(url, { max: 1 });
    try {
      expect((await createStore(another).getMaster()).content.name).toBe(
        "Renée Example",
      );
    } finally {
      await another.end();
    }
    expect((await store.readSnapshot(snapshot.id))?.content.resume.name).toBe(
      "",
    );
    const rows = await sql`SELECT * FROM master_resumes`;
    expect(rows).toHaveLength(1);
  });

  it("rejects invalid saved JSON without changing the master", async () => {
    const master = await store.getMaster();
    await expect(
      store.saveMaster(master.revision, { ...master.content, email: "bad" }),
    ).rejects.toThrow();
    expect((await store.getMaster()).revision).toBe(master.revision);
  });
});

it("migrations can run repeatedly without erasing persisted records", async () => {
  await store.createSource({ kind: "skill", title: "PostgreSQL" });
  await migrateDatabase(sql);
  expect((await store.listSources())[0].content.title).toBe("PostgreSQL");
});

it("stages imported facts once, leaves them private and never overwrites an edited master", async () => {
  const candidate = {
    documentId: "synthetic-document",
    master: { ...blankResume(), name: "Candidate Name" },
    sources: [
      {
        key: "role",
        content: { kind: "role", title: "Engineer", organization: "Example" },
      },
      {
        key: "checks",
        parentKey: "role",
        content: { kind: "accomplishment", title: "Added checks" },
      },
    ],
  };
  const first = await store.stageCandidates(candidate);
  expect(first).toMatchObject({ created: 2, skipped: 0, masterStaged: true });
  const sources = await store.listSources();
  expect(sources.every((s) => !s.verified && !s.shareable)).toBe(true);
  expect(sources.find((s) => s.kind === "accomplishment")?.parentId).toBe(
    sources.find((s) => s.kind === "role")?.id,
  );
  const master = await store.getMaster();
  await store.saveMaster(master.revision, {
    ...master.content,
    name: "Owner corrected name",
  });
  const repeat = await store.stageCandidates(candidate);
  expect(repeat).toMatchObject({ created: 0, skipped: 2, masterStaged: false });
  expect((await store.getMaster()).content.name).toBe("Owner corrected name");
  expect(await store.listSources()).toHaveLength(2);
});

it("rejects invalid import relationships atomically", async () => {
  await expect(
    store.stageCandidates({
      documentId: "bad",
      sources: [
        { key: "skill", content: { kind: "skill", title: "SQL" } },
        {
          key: "child",
          parentKey: "missing",
          content: { kind: "accomplishment", title: "Checks" },
        },
      ],
    }),
  ).rejects.toThrow();
  expect(await store.listSources()).toEqual([]);
});

it("rejects newly imported children of a previously deleted imported parent", async () => {
  await store.stageCandidates({
    documentId: "deleted-parent",
    sources: [{ key: "role", content: { kind: "role", title: "Engineer" } }],
  });
  const [role] = await store.listSources();
  await store.deleteSource(role.id, role.revision);
  await expect(
    store.stageCandidates({
      documentId: "deleted-parent",
      sources: [
        { key: "role", content: { kind: "role", title: "Engineer" } },
        {
          key: "new-child",
          parentKey: "role",
          content: { kind: "accomplishment", title: "Checks" },
        },
      ],
    }),
  ).rejects.toMatchObject({ code: "validation" });
  expect(await store.listSources()).toEqual([]);
});

it("rejects import keys that disguise a persisted skill as a parent role", async () => {
  await store.stageCandidates({
    documentId: "changed-parent",
    sources: [{ key: "parent", content: { kind: "skill", title: "SQL" } }],
  });
  await expect(
    store.stageCandidates({
      documentId: "changed-parent",
      sources: [
        { key: "parent", content: { kind: "role", title: "Engineer" } },
        {
          key: "new-child",
          parentKey: "parent",
          content: { kind: "accomplishment", title: "Checks" },
        },
      ],
    }),
  ).rejects.toMatchObject({ code: "validation" });
  expect(await store.listSources()).toHaveLength(1);
});
