CREATE TABLE "remote_work_policies" (
	"code" text PRIMARY KEY NOT NULL,
	"label_fr" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "remote_work_policies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "remote_work_policy" text;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "fk_offers_remote_work_policy" FOREIGN KEY ("remote_work_policy") REFERENCES "public"."remote_work_policies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
INSERT INTO "remote_work_policies" ("code", "label_fr") VALUES
	('full_remote', 'Télétravail complet'),
	('hybrid', 'Hybride'),
	('on_site', 'Sur site');
