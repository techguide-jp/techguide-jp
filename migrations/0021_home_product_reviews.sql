CREATE TABLE "home_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"login" text NOT NULL,
	"topic" text NOT NULL,
	"subject" text NOT NULL,
	"reaction" text,
	"messages" jsonb NOT NULL,
	"unread_by" text
);
--> statement-breakpoint
CREATE TABLE "review_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"author" text NOT NULL,
	"state" text NOT NULL,
	"terms" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"login" text NOT NULL,
	"proposal" integer DEFAULT 0 NOT NULL,
	"application" jsonb NOT NULL,
	"state" text DEFAULT 'applied' NOT NULL,
	"slot" text,
	"terms" jsonb,
	"issued_by" text,
	"repository" text,
	"issue_number" integer,
	"issue_node" text,
	"project_item_id" text,
	"report" jsonb,
	"discussions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"thanks" text
);
--> statement-breakpoint
ALTER TABLE "review_tasks" ADD CONSTRAINT "review_tasks_campaign_id_review_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."review_campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "home_reaction_key" ON "home_threads" USING btree ("login","topic","reaction");--> statement-breakpoint
CREATE INDEX "home_thread_owner" ON "home_threads" USING btree ("login","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "review_task_key" ON "review_tasks" USING btree ("campaign_id","login","proposal");--> statement-breakpoint
CREATE UNIQUE INDEX "review_task_slot" ON "review_tasks" USING btree ("campaign_id","slot");--> statement-breakpoint
CREATE UNIQUE INDEX "review_task_issue" ON "review_tasks" USING btree ("repository","issue_number");--> statement-breakpoint
CREATE INDEX "review_task_owner" ON "review_tasks" USING btree ("login");