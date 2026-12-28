CREATE TABLE "source_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_name" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone NOT NULL,
	"collected_offer_count" integer NOT NULL,
	"queued_offer_count" integer NOT NULL,
	"auto_rejected_offer_count" integer NOT NULL,
	"merged_offer_count" integer NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "source_runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "idx_source_runs_source_name_started_at" ON "source_runs" USING btree ("source_name","started_at");