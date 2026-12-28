import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

export const offerStatuses = pgTable("offer_statuses", {
  code: text("code").primaryKey(),
  labelFr: text("label_fr").notNull(),
}).enableRLS();

export const contractTypes = pgTable("contract_types", {
  code: text("code").primaryKey(),
  labelFr: text("label_fr").notNull(),
}).enableRLS();

export const remoteWorkPolicies = pgTable("remote_work_policies", {
  code: text("code").primaryKey(),
  labelFr: text("label_fr").notNull(),
}).enableRLS();

export const rejectionReasons = pgTable("rejection_reasons", {
  code: text("code").primaryKey(),
  labelFr: text("label_fr").notNull(),
}).enableRLS();

/** Tables filled by the migrations (closed lists): they must never be emptied with the application data. */
export const REFERENCE_TABLE_NAMES: readonly string[] = [
  "offer_statuses",
  "contract_types",
  "remote_work_policies",
  "rejection_reasons",
];

export const offers = pgTable(
  "offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    companyName: text("company_name").notNull(),
    city: text("city").notNull(),
    status: text("status").notNull(),
    firstPublishedAt: timestamp("first_published_at", { withTimezone: true }).notNull(),
    identityKey: text("identity_key").notNull(),
    yearlySalaryMin: integer("yearly_salary_min"),
    yearlySalaryMax: integer("yearly_salary_max"),
    dailyRateMin: integer("daily_rate_min"),
    dailyRateMax: integer("daily_rate_max"),
    compensationRawText: text("compensation_raw_text"),
    description: text("description"),
    remoteWorkPolicy: text("remote_work_policy"),
    rejectionReasonCode: text("rejection_reason_code"),
    rejectionReasonDetail: text("rejection_reason_detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_offers_identity_key").on(table.identityKey),
    foreignKey({ name: "fk_offers_status", columns: [table.status], foreignColumns: [offerStatuses.code] }),
    foreignKey({
      name: "fk_offers_remote_work_policy",
      columns: [table.remoteWorkPolicy],
      foreignColumns: [remoteWorkPolicies.code],
    }),
    foreignKey({
      name: "fk_offers_rejection_reason_code",
      columns: [table.rejectionReasonCode],
      foreignColumns: [rejectionReasons.code],
    }),
    check(
      "ck_offers_yearly_salary_range",
      sql`${table.yearlySalaryMin} is null or ${table.yearlySalaryMax} is null or ${table.yearlySalaryMin} <= ${table.yearlySalaryMax}`,
    ),
    check(
      "ck_offers_daily_rate_range",
      sql`${table.dailyRateMin} is null or ${table.dailyRateMax} is null or ${table.dailyRateMin} <= ${table.dailyRateMax}`,
    ),
  ],
).enableRLS();

export const offerContractTypes = pgTable(
  "offer_contract_types",
  {
    offerId: uuid("offer_id").notNull(),
    contractTypeCode: text("contract_type_code").notNull(),
  },
  (table) => [
    primaryKey({ name: "pk_offer_contract_types", columns: [table.offerId, table.contractTypeCode] }),
    foreignKey({ name: "fk_offer_contract_types_offer_id", columns: [table.offerId], foreignColumns: [offers.id] }),
    foreignKey({
      name: "fk_offer_contract_types_contract_type_code",
      columns: [table.contractTypeCode],
      foreignColumns: [contractTypes.code],
    }),
    index("idx_offer_contract_types_contract_type_code").on(table.contractTypeCode),
  ],
).enableRLS();

export const sourceRuns = pgTable(
  "source_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceName: text("source_name").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }).notNull(),
    collectedOfferCount: integer("collected_offer_count").notNull(),
    queuedOfferCount: integer("queued_offer_count").notNull(),
    autoRejectedOfferCount: integer("auto_rejected_offer_count").notNull(),
    mergedOfferCount: integer("merged_offer_count").notNull(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_source_runs_source_name_started_at").on(table.sourceName, table.startedAt)],
).enableRLS();

export const offerSources = pgTable(
  "offer_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    offerId: uuid("offer_id").notNull(),
    sourceName: text("source_name").notNull(),
    url: text("url").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    position: integer("position").notNull(),
  },
  (table) => [
    foreignKey({ name: "fk_offer_sources_offer_id", columns: [table.offerId], foreignColumns: [offers.id] }),
    index("idx_offer_sources_offer_id").on(table.offerId),
    unique("uq_offer_sources_offer_id_source_name_url").on(table.offerId, table.sourceName, table.url),
  ],
).enableRLS();
