import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type {
  CareerContent,
  MasterResumeContent,
  SnapshotInput,
} from "@/features/content/schema";
import type {
  ApplicationStatus,
  QuestionInput,
  SubmissionContent,
} from "@/features/applications/schema";

export const careerSources = pgTable(
  "career_sources",
  {
    id: uuid().primaryKey(),
    kind: text().notNull(),
    parentId: uuid("parent_id"),
    revision: integer().notNull().default(1),
    currentVersionId: uuid("current_version_id").notNull(),
    verified: boolean().notNull().default(false),
    shareable: boolean().notNull().default(false),
    provenance: text().notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [check("source_revision_positive", sql`${table.revision} > 0`)],
);
export const sourceVersions = pgTable("source_versions", {
  id: uuid().primaryKey(),
  sourceId: uuid("source_id")
    .notNull()
    .references(() => careerSources.id),
  content: jsonb().$type<CareerContent>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const masterResumes = pgTable(
  "master_resumes",
  {
    id: integer().primaryKey().default(1),
    revision: integer().notNull().default(1),
    content: jsonb().$type<MasterResumeContent>().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("master_singleton", sql`${table.id} = 1`),
    check("master_revision_positive", sql`${table.revision} > 0`),
  ],
);
export const contentSnapshots = pgTable("content_snapshots", {
  id: uuid().primaryKey(),
  content: jsonb().$type<SnapshotInput>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const applications = pgTable(
  "applications",
  {
    id: uuid().primaryKey(),
    company: text().notNull(),
    position: text().notNull(),
    jobDescription: text("job_description").notNull(),
    duplicateKey: text("duplicate_key").notNull(),
    status: text().$type<ApplicationStatus>().notNull().default("Draft"),
    revision: integer().notNull().default(1),
    resumeRevision: integer("resume_revision").notNull().default(1),
    resumeDraft: jsonb("resume_draft").$type<MasterResumeContent>().notNull(),
    masterRevision: integer("master_revision").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "application_status_valid",
      sql`${table.status} IN ('Draft', 'Submitted', 'Archived')`,
    ),
    check(
      "application_revisions_positive",
      sql`${table.revision} > 0 AND ${table.resumeRevision} > 0`,
    ),
  ],
);
export const applicationQuestions = pgTable(
  "application_questions",
  {
    id: uuid().primaryKey(),
    applicationId: uuid("application_id").references(() => applications.id),
    text: text().notNull().default(""),
    answer: text().notNull().default(""),
    constraints: jsonb()
      .$type<QuestionInput["constraints"]>()
      .notNull()
      .default({}),
    useJobDescription: boolean("use_job_description").notNull().default(false),
    revision: integer().notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("question_revision_positive", sql`${table.revision} > 0`),
    check(
      "standalone_without_job_context",
      sql`${table.applicationId} IS NOT NULL OR NOT ${table.useJobDescription}`,
    ),
  ],
);
export const approvedAnswers = pgTable("approved_answers", {
  id: uuid().primaryKey(),
  questionId: uuid("question_id")
    .notNull()
    .references(() => applicationQuestions.id),
  questionRevision: integer("question_revision").notNull(),
  questionText: text("question_text").notNull(),
  answer: text().notNull(),
  constraints: jsonb().$type<QuestionInput["constraints"]>().notNull(),
  approvedAt: timestamp("approved_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const applicationSubmissions = pgTable("application_submissions", {
  id: uuid().primaryKey(),
  applicationId: uuid("application_id")
    .notNull()
    .references(() => applications.id),
  content: jsonb().$type<SubmissionContent>().notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const aiSettings = pgTable(
  "ai_settings",
  {
    id: integer().primaryKey().default(1),
    enabled: boolean().notNull().default(false),
    monthlyBudgetMicros: integer("monthly_budget_micros")
      .notNull()
      .default(10000000),
  },
  (table) => [
    check("ai_settings_singleton", sql`${table.id} = 1`),
    check("ai_budget_positive", sql`${table.monthlyBudgetMicros} > 0`),
  ],
);
export const aiAttempts = pgTable(
  "ai_attempts",
  {
    id: uuid().primaryKey(),
    operationId: uuid("operation_id").notNull().unique(),
    purpose: text().notNull(),
    model: text().notNull(),
    rate: jsonb().$type<import("@/server/ai/policy").Rate>().notNull(),
    month: text().notNull(),
    status: text().notNull(),
    reservedMicros: integer("reserved_micros").notNull(),
    costMicros: integer("cost_micros"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "ai_status_valid",
      sql`${table.status} IN ('reserved','dispatched','succeeded','failed','uncertain','cancelled','reconciled')`,
    ),
    check(
      "ai_cost_nonnegative",
      sql`${table.reservedMicros} >= 0 AND (${table.costMicros} IS NULL OR ${table.costMicros} >= 0)`,
    ),
  ],
);

export const embeddingCache = pgTable(
  "embedding_cache",
  {
    identity: text().primaryKey(),
    model: text().notNull(),
    dimensions: integer().notNull(),
    preprocessing: integer().notNull().default(1),
    status: text().notNull(),
    operationId: uuid("operation_id").notNull(),
    embedding: jsonb().$type<number[]>(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "embedding_state_valid",
      sql`${table.status} IN ('pending','current','failed')`,
    ),
    check(
      "embedding_dimensions_valid",
      sql`${table.dimensions} > 0 AND ${table.dimensions} <= 1536`,
    ),
  ],
);
export const answerExclusions = pgTable("answer_exclusions", {
  answerId: uuid("answer_id")
    .primaryKey()
    .references(() => approvedAnswers.id),
  hiddenAt: timestamp("hidden_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
