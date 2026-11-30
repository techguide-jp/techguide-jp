CREATE TABLE "monthly_worker_survey_responses" (
	"worker_login" text NOT NULL,
	"send_month" text NOT NULL,
	"responses" jsonb NOT NULL,
	"survey_version" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "monthly_worker_survey_responses_worker_login_send_month_pk" PRIMARY KEY("worker_login","send_month"),
	CONSTRAINT "monthly_worker_survey_responses_month_chk" CHECK ("monthly_worker_survey_responses"."send_month" ~ '^\d{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "monthly_worker_survey_responses_array_chk" CHECK (jsonb_typeof("monthly_worker_survey_responses"."responses") = 'array')
);
--> statement-breakpoint
CREATE TABLE "monthly_worker_surveys" (
	"send_month" text PRIMARY KEY NOT NULL,
	"questions" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "monthly_worker_surveys_month_chk" CHECK ("monthly_worker_surveys"."send_month" ~ '^\d{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "monthly_worker_surveys_questions_chk" CHECK (jsonb_typeof("monthly_worker_surveys"."questions") = 'array')
);
--> statement-breakpoint
ALTER TABLE "worker_profiles" DROP CONSTRAINT "worker_profiles_partner_conditions_chk";--> statement-breakpoint
ALTER TABLE "monthly_worker_survey_responses" ADD CONSTRAINT "monthly_worker_survey_responses_worker_login_worker_profiles_login_fk" FOREIGN KEY ("worker_login") REFERENCES "public"."worker_profiles"("login") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_profiles" ADD CONSTRAINT "worker_profiles_partner_conditions_chk" CHECK (char_length("worker_profiles"."partner_conditions") <= 2000);
--> statement-breakpoint
UPDATE "monthly_worker_letter_settings"
SET "default_body" = '{対象月}も、TechGuideの業務にお力添えいただき、ありがとうございました。今月のアンケートで、あなたのことをお聞かせいただけると幸いです。',
    "version" = "version" + 1
WHERE "default_body" = '{対象月}も、TechGuideの業務にお力添えいただき、ありがとうございました。今後の稼働や取り組みたい仕事について、現在のご希望をお聞かせいただけると幸いです。';
