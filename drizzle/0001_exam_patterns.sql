CREATE TABLE "exam_patterns" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"category_id" text NOT NULL,
	"duration" integer NOT NULL,
	"instructions" text,
	"sections" jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_patterns_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "exam_questions" ADD COLUMN "section" text;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "pattern_id" text;--> statement-breakpoint
ALTER TABLE "exam_patterns" ADD CONSTRAINT "exam_patterns_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "exam_patterns_category_idx" ON "exam_patterns" USING btree ("category_id");--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_pattern_id_exam_patterns_id_fk" FOREIGN KEY ("pattern_id") REFERENCES "public"."exam_patterns"("id") ON DELETE no action ON UPDATE no action;