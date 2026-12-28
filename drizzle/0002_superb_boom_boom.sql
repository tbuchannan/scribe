CREATE TABLE "ai_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"model" text NOT NULL,
	"rate" jsonb NOT NULL,
	"month" text NOT NULL,
	"status" text NOT NULL,
	"reserved_micros" integer NOT NULL,
	"cost_micros" integer,
	"input_tokens" integer,
	"output_tokens" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "ai_attempts_operation_id_unique" UNIQUE("operation_id"),
	CONSTRAINT "ai_status_valid" CHECK ("ai_attempts"."status" IN ('reserved','dispatched','succeeded','failed','uncertain','cancelled','reconciled')),
	CONSTRAINT "ai_cost_nonnegative" CHECK ("ai_attempts"."reserved_micros" >= 0 AND ("ai_attempts"."cost_micros" IS NULL OR "ai_attempts"."cost_micros" >= 0))
);
--> statement-breakpoint
CREATE TABLE "ai_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"monthly_budget_micros" integer DEFAULT 10000000 NOT NULL,
	CONSTRAINT "ai_settings_singleton" CHECK ("ai_settings"."id" = 1),
	CONSTRAINT "ai_budget_positive" CHECK ("ai_settings"."monthly_budget_micros" > 0)
);
