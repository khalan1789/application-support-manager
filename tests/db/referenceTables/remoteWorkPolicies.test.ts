import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestDatabase, TEST_DATABASE_STARTUP_TIMEOUT_MS, type TestDatabase } from "../support/testDatabase.ts";

const FOREIGN_KEY_VIOLATION = "23503";

const OFFER_COLUMNS = "title, company_name, city, first_published_at, identity_key, status";
const OFFER_VALUES = "'Développeur TypeScript', 'Acme', 'Lyon', now(), 'developpeur typescript|acme|lyon', 'to_qualify'";

describe("remote work policies reference table (docs/RULES.md: every closed list is a reference table)", () => {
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

  it("lists exactly the remote work policies, each with a French label", async () => {
    const policyRows = await testDatabase.connection.db.execute<{ code: string; label_fr: string | null }>(
      "select code, label_fr from remote_work_policies order by code",
    );

    expect(policyRows.map((policyRow) => policyRow.code)).toEqual(["full_remote", "hybrid", "on_site"]);
    expect(policyRows.every((policyRow) => (policyRow.label_fr ?? "").trim() !== "")).toBe(true);
  });

  it("refuses an offer whose remote work policy is not in the reference table", async () => {
    const errorCode = await captureDatabaseErrorCode(
      `insert into offers (${OFFER_COLUMNS}, remote_work_policy) values (${OFFER_VALUES}, 'occasional')`,
    );

    expect(errorCode).toBe(FOREIGN_KEY_VIOLATION);
  });

  it("accepts an offer whose remote work policy is unknown", async () => {
    const errorCode = await captureDatabaseErrorCode(`insert into offers (${OFFER_COLUMNS}) values (${OFFER_VALUES})`);

    expect(errorCode).toBeUndefined();
  });
});
