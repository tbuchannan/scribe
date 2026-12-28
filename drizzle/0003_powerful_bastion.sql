CREATE TABLE "answer_exclusions" (
	"answer_id" uuid PRIMARY KEY NOT NULL,
	"hidden_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "embedding_cache" (
	"identity" text PRIMARY KEY NOT NULL,
	"model" text NOT NULL,
	"dimensions" integer NOT NULL,
	"preprocessing" integer DEFAULT 1 NOT NULL,
	"status" text NOT NULL,
	"operation_id" uuid NOT NULL,
	"embedding" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "embedding_state_valid" CHECK ("embedding_cache"."status" IN ('pending','current','failed')),
	CONSTRAINT "embedding_dimensions_valid" CHECK ("embedding_cache"."dimensions" > 0 AND "embedding_cache"."dimensions" <= 1536)
);
--> statement-breakpoint
ALTER TABLE "answer_exclusions" ADD CONSTRAINT "answer_exclusions_answer_id_approved_answers_id_fk" FOREIGN KEY ("answer_id") REFERENCES "public"."approved_answers"("id") ON DELETE no action ON UPDATE no action;