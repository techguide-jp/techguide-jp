CREATE TABLE "worker_collaborations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"worker_login" text NOT NULL,
	"send_month" text NOT NULL,
	"title" text NOT NULL,
	"stage" text NOT NULL,
	"follow_up_on" date,
	"resolution_key" text,
	"resolved_on" date,
	"coordination_minutes" integer,
	"updated_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "worker_collaborations_stage_chk" CHECK ("worker_collaborations"."stage" in ('contacted','agreed','completed','declined')),
	CONSTRAINT "worker_collaborations_resolution_chk" CHECK (("worker_collaborations"."resolution_key" is null and "worker_collaborations"."resolved_on" is null) or ("worker_collaborations"."stage" = 'completed' and "worker_collaborations"."resolution_key" is not null and "worker_collaborations"."resolved_on" is not null)),
	CONSTRAINT "worker_collaborations_duration_chk" CHECK ("worker_collaborations"."coordination_minutes" >= 0)
);
--> statement-breakpoint
ALTER TABLE "worker_collaborations" ADD CONSTRAINT "worker_collaborations_worker_login_worker_profiles_login_fk" FOREIGN KEY ("worker_login") REFERENCES "public"."worker_profiles"("login") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "worker_collaborations_month_idx" ON "worker_collaborations" USING btree ("send_month","worker_login");--> statement-breakpoint
CREATE UNIQUE INDEX "worker_collaborations_resolution_key" ON "worker_collaborations" USING btree ("resolution_key");