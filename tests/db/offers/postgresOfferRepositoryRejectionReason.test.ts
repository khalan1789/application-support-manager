import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { NewOffer } from "../../../packages/core/src/offers/offer.ts";
import { buildOfferIdentityKey } from "../../../packages/core/src/offers/offerIdentity.ts";
import { PostgresOfferRepository } from "../../../packages/db/src/offers/postgresOfferRepository.ts";
import { startTestDatabase, TEST_DATABASE_STARTUP_TIMEOUT_MS, type TestDatabase } from "../support/testDatabase.ts";

const FOREIGN_KEY_VIOLATION = "23503";

function buildNewOffer(overrides: Partial<NewOffer> = {}): NewOffer {
  return {
    title: "Stage - Développeur web",
    companyName: "Acme SAS",
    city: "Lyon",
    status: "rejected_auto",
    firstPublishedAt: new Date("2026-12-01T08:30:00Z"),
    channels: [
      {
        sourceName: "adzuna",
        url: "https://www.adzuna.fr/details/4567890123",
        publishedAt: new Date("2026-12-01T08:30:00Z"),
      },
    ],
    ...overrides,
  };
}

const internshipAtAcmeInLyonKey = buildOfferIdentityKey({
  title: "Stage - Développeur web",
  companyName: "Acme",
  city: "Lyon",
});

describe("PostgresOfferRepository rejection reason", () => {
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

  function createRepository(): PostgresOfferRepository {
    return new PostgresOfferRepository(testDatabase.connection);
  }

  it("stores the reason an offer was rejected, with its detail", async () => {
    const repository = createRepository();
    const newOffer = buildNewOffer({ rejectionReason: { code: "excluded_title_keyword", detail: "Stage" } });

    const insertedOffer = await repository.insertOffer(newOffer);
    const foundOffers = await repository.findOffersByIdentityKey(internshipAtAcmeInLyonKey);

    expect(foundOffers).toEqual([{ ...newOffer, id: insertedOffer.id }]);
  });

  it("stores a rejection reason that has no detail", async () => {
    const repository = createRepository();
    await repository.insertOffer(buildNewOffer({ rejectionReason: { code: "excluded_title_keyword" } }));

    const [foundOffer] = await repository.findOffersByIdentityKey(internshipAtAcmeInLyonKey);

    expect(foundOffer?.rejectionReason).toEqual({ code: "excluded_title_keyword" });
  });

  it("leaves the rejection reason absent for an offer that was not rejected", async () => {
    const repository = createRepository();
    await repository.insertOffer(buildNewOffer({ status: "to_qualify" }));

    const [foundOffer] = await repository.findOffersByIdentityKey(internshipAtAcmeInLyonKey);

    expect(foundOffer?.rejectionReason).toBeUndefined();
  });

  it("removes the rejection reason when a rejected offer is saved without one", async () => {
    const repository = createRepository();
    const insertedOffer = await repository.insertOffer(
      buildNewOffer({ rejectionReason: { code: "excluded_title_keyword", detail: "Stage" } }),
    );
    const offerWithoutReason = { ...insertedOffer };
    delete offerWithoutReason.rejectionReason;

    await repository.saveOffer({ ...offerWithoutReason, status: "to_review" });
    const [savedOffer] = await repository.findOffersByIdentityKey(internshipAtAcmeInLyonKey);

    expect(savedOffer?.status).toBe("to_review");
    expect(savedOffer?.rejectionReason).toBeUndefined();
  });

  it("lists the automatic rejection reason in the rejection reasons reference table, with a French label", async () => {
    const reasonRows = await testDatabase.connection.db.execute<{ code: string; label_fr: string | null }>(
      "select code, label_fr from rejection_reasons where code = 'excluded_title_keyword'",
    );

    expect(reasonRows).toHaveLength(1);
    expect((reasonRows[0]?.label_fr ?? "").trim()).not.toBe("");
  });

  it("refuses an offer whose rejection reason is not in the reference table", async () => {
    let errorCode: string | undefined;
    try {
      await testDatabase.connection.db.execute(
        `insert into offers (title, company_name, city, first_published_at, identity_key, status, rejection_reason_code)
         values ('Développeur', 'Acme', 'Lyon', now(), 'acme|developpeur|lyon', 'rejected_auto', 'too_far_away_from_home')`,
      );
    } catch (caughtError) {
      const databaseError = caughtError as { code?: string; cause?: { code?: string } };
      errorCode = databaseError.cause?.code ?? databaseError.code;
    }

    expect(errorCode).toBe(FOREIGN_KEY_VIOLATION);
  });
});
