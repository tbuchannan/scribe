CREATE TABLE "career_sources" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"parent_id" uuid,
	"revision" integer DEFAULT 1 NOT NULL,
	"current_version_id" uuid NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"shareable" boolean DEFAULT false NOT NULL,
	"provenance" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "source_revision_positive" CHECK ("career_sources"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "content_snapshots" (
	"id" uuid PRIMARY KEY NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "master_resumes" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"content" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "master_singleton" CHECK ("master_resumes"."id" = 1),
	CONSTRAINT "master_revision_positive" CHECK ("master_resumes"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "source_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"source_id" uuid NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "source_versions" ADD CONSTRAINT "source_versions_source_id_career_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."career_sources"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE career_sources ADD CONSTRAINT career_parent_fk FOREIGN KEY (parent_id) REFERENCES career_sources(id);
--> statement-breakpoint
ALTER TABLE career_sources ADD CONSTRAINT career_kind_check CHECK (kind IN ('role', 'project', 'skill', 'accomplishment'));
--> statement-breakpoint
ALTER TABLE career_sources ADD CONSTRAINT sharing_requires_verification CHECK (NOT shareable OR verified);
--> statement-breakpoint
ALTER TABLE source_versions ADD CONSTRAINT source_version_owner_unique UNIQUE (id, source_id);
--> statement-breakpoint
ALTER TABLE career_sources ADD CONSTRAINT current_version_owner_fk FOREIGN KEY (current_version_id, id) REFERENCES source_versions(id, source_id) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
CREATE FUNCTION prevent_content_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Historical content is immutable'; END; $$;
--> statement-breakpoint
CREATE TRIGGER immutable_source_versions BEFORE UPDATE OR DELETE ON source_versions FOR EACH ROW EXECUTE FUNCTION prevent_content_mutation();
--> statement-breakpoint
CREATE TRIGGER immutable_snapshots BEFORE UPDATE OR DELETE ON content_snapshots FOR EACH ROW EXECUTE FUNCTION prevent_content_mutation();
