import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { and, asc, eq, inArray, isNull, sql as expression } from "drizzle-orm";
import {
  careerSources,
  sourceVersions,
  masterResumes,
  contentSnapshots,
} from "@/server/db/schema";
import {
  careerContentSchema,
  masterResumeSchema,
  snapshotSchema,
  candidateBatchSchema,
  blankResume,
  type CareerContent,
  type SnapshotInput,
} from "@/features/content/schema";
import { AppError } from "@/server/errors";

export type SourceView = {
  id: string;
  kind: string;
  parentId: string | null;
  revision: number;
  versionId: string;
  verified: boolean;
  shareable: boolean;
  provenance: string;
  content: CareerContent;
};
export function createStore(client: Sql) {
  const db = drizzle(client);
  type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
  async function current(tx: Tx, id: string, expected: number) {
    const [source] = await tx
      .select()
      .from(careerSources)
      .where(and(eq(careerSources.id, id), isNull(careerSources.deletedAt)))
      .for("update");
    if (!source) throw new AppError("not_found", "Source not found.");
    if (source.revision !== expected)
      throw new AppError(
        "conflict",
        "This source changed elsewhere. Your input is preserved; load the latest saved version before saving again.",
      );
    return source;
  }
  async function validateParent(
    tx: Tx,
    content: CareerContent,
    ownId?: string,
  ) {
    if (!content.parentId) return;
    const [parent] = await tx
      .select()
      .from(careerSources)
      .where(
        and(
          eq(careerSources.id, content.parentId),
          isNull(careerSources.deletedAt),
        ),
      )
      .for("update");
    if (
      content.kind !== "accomplishment" ||
      !parent ||
      !["role", "project"].includes(parent.kind) ||
      content.parentId === ownId
    ) {
      throw new AppError(
        "validation",
        "An accomplishment can link only to an active role or project.",
      );
    }
  }
  const selectView = {
    id: careerSources.id,
    kind: careerSources.kind,
    parentId: careerSources.parentId,
    revision: careerSources.revision,
    versionId: careerSources.currentVersionId,
    verified: careerSources.verified,
    shareable: careerSources.shareable,
    provenance: careerSources.provenance,
    content: sourceVersions.content,
  };
  async function getSource(id: string): Promise<SourceView> {
    const [row] = await db
      .select(selectView)
      .from(careerSources)
      .innerJoin(
        sourceVersions,
        eq(careerSources.currentVersionId, sourceVersions.id),
      )
      .where(eq(careerSources.id, id));
    if (!row) throw new AppError("not_found", "Source not found.");
    return row;
  }
  return {
    getSource,
    async stageCandidates(input: unknown) {
      const batch = candidateBatchSchema.parse(input);
      return db.transaction(async (tx) => {
        await tx.execute(
          expression`SELECT pg_advisory_xact_lock(hashtext(${batch.documentId}))`,
        );
        let created = 0,
          skipped = 0,
          masterStaged = false;
        const ids = new Map<string, string>();
        for (const source of batch.sources) {
          const provenance = `import:${batch.documentId}:${source.key}`;
          const [existing] = await tx
            .select()
            .from(careerSources)
            .where(eq(careerSources.provenance, provenance))
            .for("update");
          if (existing && existing.kind !== source.content.kind)
            throw new AppError(
              "validation",
              "An import key cannot change the type of an existing source. Use a new document or source key.",
            );
          ids.set(source.key, existing?.id ?? randomUUID());
          if (existing) skipped++;
        }
        for (const source of [...batch.sources].sort(
          (a, b) => Number(!!a.parentKey) - Number(!!b.parentKey),
        )) {
          const provenance = `import:${batch.documentId}:${source.key}`;
          const [existing] = await tx
            .select()
            .from(careerSources)
            .where(eq(careerSources.provenance, provenance));
          if (existing) continue;
          const id = ids.get(source.key)!;
          const versionId = randomUUID();
          const content = { ...source.content };
          delete content.parentId;
          const parentId = source.parentKey ? ids.get(source.parentKey)! : null;
          await validateParent(tx, { ...content, parentId }, id);
          await tx.insert(careerSources).values({
            id,
            kind: content.kind,
            parentId,
            currentVersionId: versionId,
            provenance,
          });
          await tx
            .insert(sourceVersions)
            .values({ id: versionId, sourceId: id, content });
          created++;
        }
        if (batch.master) {
          await tx
            .insert(masterResumes)
            .values({ id: 1, content: blankResume() })
            .onConflictDoNothing();
          const [master] = await tx
            .select()
            .from(masterResumes)
            .where(eq(masterResumes.id, 1))
            .for("update");
          if (
            master.revision === 1 &&
            isDeepStrictEqual(master.content, blankResume())
          ) {
            await tx
              .update(masterResumes)
              .set({
                content: batch.master,
                revision: 2,
                updatedAt: new Date(),
              })
              .where(eq(masterResumes.id, 1));
            masterStaged = true;
          }
        }
        return { created, skipped, masterStaged };
      });
    },
    async listSources(): Promise<SourceView[]> {
      return db
        .select(selectView)
        .from(careerSources)
        .innerJoin(
          sourceVersions,
          eq(careerSources.currentVersionId, sourceVersions.id),
        )
        .where(isNull(careerSources.deletedAt))
        .orderBy(asc(careerSources.createdAt), asc(careerSources.id));
    },
    async createSource(
      input: unknown,
      provenance = "manual",
    ): Promise<SourceView> {
      const parsed = careerContentSchema.parse(input);
      const id = randomUUID(),
        versionId = randomUUID();
      await db.transaction(async (tx) => {
        await validateParent(tx, parsed);
        const { parentId, ...content } = parsed;
        await tx.insert(careerSources).values({
          id,
          kind: parsed.kind,
          parentId: parentId ?? null,
          currentVersionId: versionId,
          provenance,
        });
        await tx
          .insert(sourceVersions)
          .values({ id: versionId, sourceId: id, content });
      });
      return getSource(id);
    },
    async updateSource(
      id: string,
      expected: number,
      input: unknown,
    ): Promise<SourceView> {
      const parsed = careerContentSchema.parse(input);
      await db.transaction(async (tx) => {
        const previous = await current(tx, id, expected);
        if (previous.kind !== parsed.kind)
          throw new AppError(
            "validation",
            "Source type cannot change after creation.",
          );
        await validateParent(tx, parsed, id);
        const { parentId, ...content } = parsed;
        const versionId = randomUUID();
        await tx
          .insert(sourceVersions)
          .values({ id: versionId, sourceId: id, content });
        await tx
          .update(careerSources)
          .set({
            parentId: parentId ?? null,
            currentVersionId: versionId,
            revision: expected + 1,
            verified: false,
            shareable: false,
            updatedAt: new Date(),
          })
          .where(eq(careerSources.id, id));
      });
      return getSource(id);
    },
    async setVerification(
      id: string,
      expected: number,
      verified: boolean,
    ): Promise<SourceView> {
      await db.transaction(async (tx) => {
        await current(tx, id, expected);
        await tx
          .update(careerSources)
          .set({
            verified,
            ...(!verified ? { shareable: false } : {}),
            revision: expected + 1,
            updatedAt: new Date(),
          })
          .where(eq(careerSources.id, id));
      });
      return getSource(id);
    },
    async setSharing(
      id: string,
      expected: number,
      shareable: boolean,
    ): Promise<SourceView> {
      await db.transaction(async (tx) => {
        const source = await current(tx, id, expected);
        if (shareable && !source.verified)
          throw new AppError(
            "validation",
            "Verify this version before allowing external sharing.",
          );
        await tx
          .update(careerSources)
          .set({ shareable, revision: expected + 1, updatedAt: new Date() })
          .where(eq(careerSources.id, id));
      });
      return getSource(id);
    },
    async deleteSource(id: string, expected: number): Promise<void> {
      await db.transaction(async (tx) => {
        await current(tx, id, expected);
        const children = await tx
          .select({ id: careerSources.id })
          .from(careerSources)
          .where(
            and(
              eq(careerSources.parentId, id),
              isNull(careerSources.deletedAt),
            ),
          );
        if (children.length)
          throw new AppError(
            "validation",
            "Reassign or delete linked accomplishments before deleting this role or project.",
          );
        await tx
          .update(careerSources)
          .set({
            deletedAt: new Date(),
            verified: false,
            shareable: false,
            revision: expected + 1,
            updatedAt: new Date(),
          })
          .where(eq(careerSources.id, id));
      });
    },
    async sourceHistory(id: string) {
      return db
        .select()
        .from(sourceVersions)
        .where(eq(sourceVersions.sourceId, id))
        .orderBy(asc(sourceVersions.createdAt), asc(sourceVersions.id));
    },
    async externalContext(ids: string[]) {
      if (!ids.length) return [];
      return db
        .select({
          sourceId: careerSources.id,
          versionId: sourceVersions.id,
          content: sourceVersions.content,
        })
        .from(careerSources)
        .innerJoin(
          sourceVersions,
          eq(careerSources.currentVersionId, sourceVersions.id),
        )
        .where(
          and(
            inArray(careerSources.id, ids),
            isNull(careerSources.deletedAt),
            eq(careerSources.verified, true),
            eq(careerSources.shareable, true),
          ),
        );
    },
    async getMaster() {
      await db
        .insert(masterResumes)
        .values({ id: 1, content: blankResume() })
        .onConflictDoNothing();
      const [master] = await db
        .select()
        .from(masterResumes)
        .where(eq(masterResumes.id, 1));
      return master;
    },
    async saveMaster(expected: number, input: unknown) {
      const content = masterResumeSchema.parse(input);
      const [saved] = await db
        .update(masterResumes)
        .set({
          content,
          revision: expression`${masterResumes.revision} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(eq(masterResumes.id, 1), eq(masterResumes.revision, expected)),
        )
        .returning();
      if (!saved)
        throw new AppError(
          "conflict",
          "The master résumé changed elsewhere. Your input is preserved; load the latest saved version before saving again.",
        );
      return saved;
    },
    async createSnapshot(input: SnapshotInput) {
      const content = snapshotSchema.parse(input);
      const [snapshot] = await db
        .insert(contentSnapshots)
        .values({ id: randomUUID(), content })
        .returning();
      return snapshot;
    },
    async readSnapshot(id: string) {
      const [snapshot] = await db
        .select()
        .from(contentSnapshots)
        .where(eq(contentSnapshots.id, id));
      return snapshot ?? null;
    },
  };
}
