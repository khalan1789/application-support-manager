import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestDatabase, TEST_DATABASE_STARTUP_TIMEOUT_MS, type TestDatabase } from "../support/testDatabase.ts";

const FOREIGN_KEY_VIOLATION = "23503";
const CHECK_VIOLATION = "23514";

const OFFER_COLUMNS = "title, company_name, city, first_published_at, identity_key";
const OFFER_VALUES = "'Développeur TypeScript', 'Acme', 'Lyon', now(), 'developpeur typescript|acme|lyon'";

describe("reference tables and value constraints (docs/RULES.md: every closed list is a reference table)", () => {
  let testDatabase: TestDatabase;

  beforeAll(async () => {
    testDatabase = await startTestDatabase();
  }, TEST_DATABASE_STARTUP_TIMEOUT_MS);

  afterAll(async () => {
    await testDatabase.stop();
  });

  beforeEach(async () => {
    await testDatabase.clearAllTables();
  });

  async function selectReferenceRows(tableName: string): Promise<{ code: string; label_fr: string | null }[]> {
    return testDatabase.connection.db.execute<{ code: string; label_fr: string | null }>(
      `select code, label_fr from ${tableName} order by code`,
    );
  }

  /** Runs a statement expected to fail and returns the PostgreSQL error code (SQLSTATE) it failed with. */
  async function captureDatabaseErrorCode(statement: string): Promise<string | undefined> {
    try {
      await testDatabase.connection.db.execute(statement);
    } catch (caughtError) {
      const databaseError = caughtError as { code?: string; cause?: { code?: string } };
      return databaseError.cause?.code ?? databaseError.code;
    }
    return undefined;
  }

  it("lists exactly the contract types searched for, each with a French label", async () => {
    const contractTypeRows = await selectReferenceRows("contract_types");

    expect(contractTypeRows.map((contractTypeRow) => contractTypeRow.code)).toEqual([
      "fixed_term",
      "freelance",
      "permanent",
    ]);
    expect(contractTypeRows.every((contractTypeRow) => (contractTypeRow.label_fr ?? "").trim() !== "")).toBe(true);
  });

  it("lists every offer status, each with a French label", async () => {
    const statusRows = await selectReferenceRows("offer_statuses");

    expect(statusRows.map((statusRow) => statusRow.code)).toEqual([
      "rejected_auto",
      "rejected_manually",
      "snoozed",
      "to_qualify",
      "to_review",
      "validated",
    ]);
    expect(statusRows.every((statusRow) => (statusRow.label_fr ?? "").trim() !== "")).toBe(true);
  });

  it("refuses an offer whose status is not in the offer statuses reference table", async () => {
    const errorCode = await captureDatabaseErrorCode(
      `insert into offers (${OFFER_COLUMNS}, status) values (${OFFER_VALUES}, 'archived')`,
    );

    expect(errorCode).toBe(FOREIGN_KEY_VIOLATION);
  });

  it("refuses to link an offer to a contract type that is not in the reference table", async () => {
    await testDatabase.connection.db.execute(
      `insert into offers (${OFFER_COLUMNS}, status) values (${OFFER_VALUES}, 'to_qualify')`,
    );

    const errorCode = await captureDatabaseErrorCode(
      `insert into offer_contract_types (offer_id, contract_type_code) select id, 'internship' from offers`,
    );

    expect(errorCode).toBe(FOREIGN_KEY_VIOLATION);
  });

  it("refuses a yearly salary range whose minimum is above its maximum", async () => {
    const errorCode = await captureDatabaseErrorCode(
      `insert into offers (${OFFER_COLUMNS}, status, yearly_salary_min, yearly_salary_max)
       values (${OFFER_VALUES}, 'to_qualify', 55000, 45000)`,
    );

    expect(errorCode).toBe(CHECK_VIOLATION);
  });

  it("refuses a daily rate range whose minimum is above its maximum", async () => {
    const errorCode = await captureDatabaseErrorCode(
      `insert into offers (${OFFER_COLUMNS}, status, daily_rate_min, daily_rate_max)
       values (${OFFER_VALUES}, 'to_qualify', 600, 500)`,
    );

    expect(errorCode).toBe(CHECK_VIOLATION);
  });

  it("accepts an offer with both a yearly salary and a daily rate", async () => {
    const errorCode = await captureDatabaseErrorCode(
      `insert into offers (${OFFER_COLUMNS}, status, yearly_salary_min, yearly_salary_max, daily_rate_min, daily_rate_max)
       values (${OFFER_VALUES}, 'to_qualify', 45000, 55000, 450, 550)`,
    );

    expect(errorCode).toBeUndefined();
  });
});
