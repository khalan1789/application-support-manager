CREATE TABLE "contract_types" (
	"code" text PRIMARY KEY NOT NULL,
	"label_fr" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contract_types" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "offer_contract_types" (
	"offer_id" uuid NOT NULL,
	"contract_type_code" text NOT NULL,
	CONSTRAINT "pk_offer_contract_types" PRIMARY KEY("offer_id","contract_type_code")
);
--> statement-breakpoint
ALTER TABLE "offer_contract_types" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "offer_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offer_id" uuid NOT NULL,
	"source_name" text NOT NULL,
	"url" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "uq_offer_sources_offer_id_source_name_url" UNIQUE("offer_id","source_name","url")
);
--> statement-breakpoint
ALTER TABLE "offer_sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "offer_statuses" (
	"code" text PRIMARY KEY NOT NULL,
	"label_fr" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "offer_statuses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"company_name" text NOT NULL,
	"city" text NOT NULL,
	"status" text NOT NULL,
	"first_published_at" timestamp with time zone NOT NULL,
	"identity_key" text NOT NULL,
	"yearly_salary_min" integer,
	"yearly_salary_max" integer,
	"daily_rate_min" integer,
	"daily_rate_max" integer,
	"compensation_raw_text" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_offers_yearly_salary_range" CHECK ("offers"."yearly_salary_min" is null or "offers"."yearly_salary_max" is null or "offers"."yearly_salary_min" <= "offers"."yearly_salary_max"),
	CONSTRAINT "ck_offers_daily_rate_range" CHECK ("offers"."daily_rate_min" is null or "offers"."daily_rate_max" is null or "offers"."daily_rate_min" <= "offers"."daily_rate_max")
);
--> statement-breakpoint
ALTER TABLE "offers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "offer_contract_types" ADD CONSTRAINT "fk_offer_contract_types_offer_id" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer_contract_types" ADD CONSTRAINT "fk_offer_contract_types_contract_type_code" FOREIGN KEY ("contract_type_code") REFERENCES "public"."contract_types"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer_sources" ADD CONSTRAINT "fk_offer_sources_offer_id" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "fk_offers_status" FOREIGN KEY ("status") REFERENCES "public"."offer_statuses"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_offer_contract_types_contract_type_code" ON "offer_contract_types" USING btree ("contract_type_code");--> statement-breakpoint
CREATE INDEX "idx_offer_sources_offer_id" ON "offer_sources" USING btree ("offer_id");--> statement-breakpoint
CREATE INDEX "idx_offers_identity_key" ON "offers" USING btree ("identity_key");--> statement-breakpoint
INSERT INTO "offer_statuses" ("code", "label_fr") VALUES
	('to_qualify', 'À qualifier'),
	('to_review', 'À vérifier'),
	('validated', 'Validée'),
	('rejected_auto', 'Rejetée automatiquement'),
	('rejected_manually', 'Rejetée manuellement'),
	('snoozed', 'De côté');--> statement-breakpoint
INSERT INTO "contract_types" ("code", "label_fr") VALUES
	('permanent', 'CDI'),
	('fixed_term', 'CDD'),
	('freelance', 'Freelance');
