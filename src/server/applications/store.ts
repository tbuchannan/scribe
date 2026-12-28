import { randomUUID } from "node:crypto";
import type { Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql as expression,
} from "drizzle-orm";
import {
  applications,
  applicationQuestions,
  approvedAnswers,
  applicationSubmissions,
  masterResumes,
  answerExclusions,
} from "@/server/db/schema";
import {
  applicationSchema,
  questionSchema,
  normalizeDuplicateText,
  transitionAllowed,
  approvalViolations,
  type ApplicationStatus,
  type SubmissionContent,
} from "@/features/applications/schema";
import { blankResume, masterResumeSchema } from "@/features/content/schema";
import { AppError } from "@/server/errors";

export type ApplicationView = typeof applications.$inferSelect;
export type QuestionView = typeof applicationQuestions.$inferSelect;
export type ApprovedView = typeof approvedAnswers.$inferSelect;
export type SubmissionView = typeof applicationSubmissions.$inferSelect;
const literalSearch = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
const conflict = () =>
  new AppError(
    "conflict",
    "This record changed elsewhere. Your input is preserved. Load the saved version before trying again.",
  );

export function createApplicationStore(client: Sql) {
  const db = drizzle(client);
  type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
  async function getApplication(id: string) {
    const [application] = await db
      .select()
      .from(applications)
      .where(eq(applications.id, id));
    if (!application) throw new AppError("not_found", "Application not found.");
    return application;
  }
  async function getQuestion(id: string) {
    const [question] = await db
      .select()
      .from(applicationQuestions)
      .where(eq(applicationQuestions.id, id));
    if (!question) throw new AppError("not_found", "Question not found.");
    return question;
  }
  async function lockedApplication(tx: Tx, id: string, expected: number) {
    const [row] = await tx
      .select()
      .from(applications)
      .where(eq(applications.id, id))
      .for("update");
    if (!row) throw new AppError("not_found", "Application not found.");
    if (row.revision !== expected) throw conflict();
    return row;
  }
  const duplicateKey = (value: {
    company: string;
    position: string;
    jobDescription: string;
  }) =>
    JSON.stringify(
      [value.company, value.position, value.jobDescription].map(
        normalizeDuplicateText,
      ),
    );
  return {
    getApplication,
    getQuestion,
    async listApplications(
      search = "",
      status: ApplicationStatus | "all" = "all",
    ) {
      const pattern = literalSearch(search.trim());
      return db
        .select()
        .from(applications)
        .where(
          and(
            status === "all" ? undefined : eq(applications.status, status),
            search.trim()
              ? or(
                  ilike(applications.company, pattern),
                  ilike(applications.position, pattern),
                  ilike(applications.jobDescription, pattern),
                )
              : undefined,
          ),
        )
        .orderBy(desc(applications.updatedAt), desc(applications.id));
    },
    async createApplication(input: unknown, allowDuplicate = false) {
      const content = applicationSchema.parse(input);
      const key = duplicateKey(content);
      return db.transaction(async (tx) => {
        await tx.execute(
          expression`SELECT pg_advisory_xact_lock(hashtext(${key}))`,
        );
        const duplicates = await tx
          .select({
            id: applications.id,
            company: applications.company,
            position: applications.position,
            status: applications.status,
          })
          .from(applications)
          .where(eq(applications.duplicateKey, key));
        if (duplicates.length && !allowDuplicate)
          return { application: null, duplicates };
        await tx
          .insert(masterResumes)
          .values({ id: 1, content: blankResume() })
          .onConflictDoNothing();
        const [master] = await tx
          .select()
          .from(masterResumes)
          .where(eq(masterResumes.id, 1));
        const [application] = await tx
          .insert(applications)
          .values({
            id: randomUUID(),
            ...content,
            duplicateKey: key,
            resumeDraft: master.content,
            masterRevision: master.revision,
          })
          .returning();
        return { application, duplicates };
      });
    },
    async updateApplication(id: string, expected: number, input: unknown) {
      const content = applicationSchema.parse(input);
      const [saved] = await db
        .update(applications)
        .set({
          ...content,
          duplicateKey: duplicateKey(content),
          revision: expected + 1,
          updatedAt: new Date(),
        })
        .where(
          and(eq(applications.id, id), eq(applications.revision, expected)),
        )
        .returning();
      if (!saved) {
        await getApplication(id);
        throw conflict();
      }
      return saved;
    },
    async saveResume(id: string, expected: number, input: unknown) {
      const content = masterResumeSchema.parse(input);
      const [saved] = await db
        .update(applications)
        .set({
          resumeDraft: content,
          resumeRevision: expected + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(applications.id, id),
            eq(applications.resumeRevision, expected),
          ),
        )
        .returning();
      if (!saved) {
        await getApplication(id);
        throw conflict();
      }
      return saved;
    },
    async transitionApplication(
      id: string,
      expected: number,
      status: ApplicationStatus,
    ) {
      return db.transaction(
        async (tx) => {
          const application = await lockedApplication(tx, id, expected);
          if (!transitionAllowed(application.status, status))
            throw new AppError(
              "validation",
              "Reopen archived applications as Draft before marking Submitted. Choose a different status.",
            );
          if (status === "Submitted") {
            const questions = await tx
              .select({
                id: applicationQuestions.id,
                text: applicationQuestions.text,
                constraints: applicationQuestions.constraints,
                useJobDescription: applicationQuestions.useJobDescription,
              })
              .from(applicationQuestions)
              .where(eq(applicationQuestions.applicationId, id));
            const answers = questions.length
              ? await tx
                  .select()
                  .from(approvedAnswers)
                  .where(
                    inArray(
                      approvedAnswers.questionId,
                      questions.map((q) => q.id),
                    ),
                  )
              : [];
            const content: SubmissionContent = {
              company: application.company,
              position: application.position,
              jobDescription: application.jobDescription,
              resume: application.resumeDraft,
              questions,
              answers,
            };
            await tx
              .insert(applicationSubmissions)
              .values({ id: randomUUID(), applicationId: id, content });
          }
          const [saved] = await tx
            .update(applications)
            .set({ status, revision: expected + 1, updatedAt: new Date() })
            .where(eq(applications.id, id))
            .returning();
          return saved;
        },
        { isolationLevel: "repeatable read" },
      );
    },
    async listSubmissions(applicationId: string) {
      await getApplication(applicationId);
      return db
        .select()
        .from(applicationSubmissions)
        .where(eq(applicationSubmissions.applicationId, applicationId))
        .orderBy(desc(applicationSubmissions.submittedAt));
    },
    async createQuestion(applicationId: string | null) {
      if (applicationId) await getApplication(applicationId);
      const [question] = await db
        .insert(applicationQuestions)
        .values({
          id: randomUUID(),
          applicationId,
          useJobDescription: applicationId !== null,
        })
        .returning();
      return question;
    },
    async listQuestions(applicationId: string | null) {
      return db
        .select()
        .from(applicationQuestions)
        .where(
          applicationId
            ? eq(applicationQuestions.applicationId, applicationId)
            : isNull(applicationQuestions.applicationId),
        )
        .orderBy(applicationQuestions.createdAt, applicationQuestions.id);
    },
    async saveQuestion(id: string, expected: number, input: unknown) {
      const content = questionSchema.parse(input);
      const question = await getQuestion(id);
      const [saved] = await db
        .update(applicationQuestions)
        .set({
          ...content,
          useJobDescription:
            question.applicationId !== null && content.useJobDescription,
          revision: expected + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(applicationQuestions.id, id),
            eq(applicationQuestions.revision, expected),
          ),
        )
        .returning();
      if (!saved) throw conflict();
      return saved;
    },
    async approveQuestion(id: string, expected: number) {
      return db.transaction(async (tx) => {
        const [question] = await tx
          .select()
          .from(applicationQuestions)
          .where(eq(applicationQuestions.id, id))
          .for("update");
        if (!question) throw new AppError("not_found", "Question not found.");
        if (question.revision !== expected) throw conflict();
        const violations = approvalViolations(question);
        if (violations.length)
          throw new AppError("validation", violations.join(" "));
        const [existing] = await tx
          .select()
          .from(approvedAnswers)
          .where(
            and(
              eq(approvedAnswers.questionId, id),
              eq(approvedAnswers.questionRevision, expected),
            ),
          );
        if (existing) return existing;
        const [approved] = await tx
          .insert(approvedAnswers)
          .values({
            id: randomUUID(),
            questionId: id,
            questionRevision: expected,
            questionText: question.text,
            answer: question.answer,
            constraints: question.constraints,
          })
          .returning();
        return approved;
      });
    },
    async listApprovedAnswers(search = "") {
      const pattern = literalSearch(search.trim());
      return db
        .select()
        .from(approvedAnswers)
        .where(
          and(
            expression`NOT EXISTS (SELECT 1 FROM ${answerExclusions} WHERE ${answerExclusions.answerId}=${approvedAnswers.id})`,
            search.trim()
              ? or(
                  ilike(approvedAnswers.questionText, pattern),
                  ilike(approvedAnswers.answer, pattern),
                )
              : undefined,
          ),
        )
        .orderBy(desc(approvedAnswers.approvedAt));
    },
  };
}
