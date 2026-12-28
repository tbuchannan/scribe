CREATE TABLE "application_questions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"application_id" uuid,
	"text" text DEFAULT '' NOT NULL,
	"answer" text DEFAULT '' NOT NULL,
	"constraints" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"use_job_description" boolean DEFAULT false NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_revision_positive" CHECK ("application_questions"."revision" > 0),
	CONSTRAINT "standalone_without_job_context" CHECK ("application_questions"."application_id" IS NOT NULL OR NOT "application_questions"."use_job_description")
);
--> statement-breakpoint
CREATE TABLE "application_submissions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"application_id" uuid NOT NULL,
	"content" jsonb NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company" text NOT NULL,
	"position" text NOT NULL,
	"job_description" text NOT NULL,
	"duplicate_key" text NOT NULL,
	"status" text DEFAULT 'Draft' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"resume_revision" integer DEFAULT 1 NOT NULL,
	"resume_draft" jsonb NOT NULL,
	"master_revision" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_status_valid" CHECK ("applications"."status" IN ('Draft', 'Submitted', 'Archived')),
	CONSTRAINT "application_revisions_positive" CHECK ("applications"."revision" > 0 AND "applications"."resume_revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "approved_answers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"question_id" uuid NOT NULL,
	"question_revision" integer NOT NULL,
	"question_text" text NOT NULL,
	"answer" text NOT NULL,
	"constraints" jsonb NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "application_questions" ADD CONSTRAINT "application_questions_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_submissions" ADD CONSTRAINT "application_submissions_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approved_answers" ADD CONSTRAINT "approved_answers_question_id_application_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."application_questions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX approved_question_revision_unique ON approved_answers(question_id, question_revision);
--> statement-breakpoint
CREATE TRIGGER immutable_approved_answers BEFORE UPDATE OR DELETE ON approved_answers FOR EACH ROW EXECUTE FUNCTION prevent_content_mutation();
--> statement-breakpoint
CREATE TRIGGER immutable_application_submissions BEFORE UPDATE OR DELETE ON application_submissions FOR EACH ROW EXECUTE FUNCTION prevent_content_mutation();
