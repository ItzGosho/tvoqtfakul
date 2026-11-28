CREATE TYPE "public"."question_status" AS ENUM('open', 'answered', 'closed', 'reported');--> statement-breakpoint
ALTER TYPE "public"."role" ADD VALUE 'consultant';--> statement-breakpoint
CREATE TABLE "assistant_chats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_chats_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "assistant_guest_usage" (
	"guest_key" text NOT NULL,
	"day" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "assistant_guest_usage_guest_key_day_pk" PRIMARY KEY("guest_key","day")
);
--> statement-breakpoint
CREATE TABLE "consultant_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asker_id" uuid NOT NULL,
	"uni" text,
	"consultant_id" uuid,
	"text" text NOT NULL,
	"context" text,
	"shared_directions" jsonb,
	"status" "question_status" DEFAULT 'open' NOT NULL,
	"answer" text,
	"answered_by" uuid,
	"answered_at" timestamp with time zone,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "blocked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "consultant_uni" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "consultant_title" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "consultant_proof_url" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "consultant_hours" jsonb;--> statement-breakpoint
ALTER TABLE "assistant_chats" ADD CONSTRAINT "assistant_chats_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultant_questions" ADD CONSTRAINT "consultant_questions_asker_id_users_id_fk" FOREIGN KEY ("asker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultant_questions" ADD CONSTRAINT "consultant_questions_consultant_id_users_id_fk" FOREIGN KEY ("consultant_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultant_questions" ADD CONSTRAINT "consultant_questions_answered_by_users_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_updated_idx" ON "assistant_chats" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "questions_asker_idx" ON "consultant_questions" USING btree ("asker_id");--> statement-breakpoint
CREATE INDEX "questions_uni_idx" ON "consultant_questions" USING btree ("uni","status");