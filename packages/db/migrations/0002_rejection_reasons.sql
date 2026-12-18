CREATE TABLE "rejection_reasons" (
	"code" text PRIMARY KEY NOT NULL,
	"label_fr" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rejection_reasons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "rejection_reason_code" text;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "rejection_reason_detail" text;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "fk_offers_rejection_reason_code" FOREIGN KEY ("rejection_reason_code") REFERENCES "public"."rejection_reasons"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
INSERT INTO "rejection_reasons" ("code", "label_fr") VALUES
	('excluded_title_keyword', 'Mot-clé exclu dans le titre');