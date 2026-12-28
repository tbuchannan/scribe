import { pgTable, uuid, text, integer, boolean, timestamp, jsonb, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { CareerContent, MasterResumeContent, SnapshotInput } from "@/features/content/schema";

export const careerSources = pgTable("career_sources", {
  id: uuid().primaryKey(), kind: text().notNull(), parentId: uuid("parent_id"),
  revision: integer().notNull().default(1), currentVersionId: uuid("current_version_id").notNull(),
  verified: boolean().notNull().default(false), shareable: boolean().notNull().default(false),
  provenance: text().notNull().default("manual"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, table => [check("source_revision_positive", sql`${table.revision} > 0`)]);
export const sourceVersions = pgTable("source_versions", {
  id: uuid().primaryKey(), sourceId: uuid("source_id").notNull().references(() => careerSources.id),
  content: jsonb().$type<CareerContent>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const masterResumes = pgTable("master_resumes", {
  id: integer().primaryKey().default(1), revision: integer().notNull().default(1),
  content: jsonb().$type<MasterResumeContent>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [check("master_singleton", sql`${table.id} = 1`), check("master_revision_positive", sql`${table.revision} > 0`)]);
export const contentSnapshots = pgTable("content_snapshots", {
  id: uuid().primaryKey(), content: jsonb().$type<SnapshotInput>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
