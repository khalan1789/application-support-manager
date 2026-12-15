import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { NewOffer } from "../../../packages/core/src/offers/offer.ts";
import { buildOfferIdentityKey } from "../../../packages/core/src/offers/offerIdentity.ts";
import { PostgresOfferRepository } from "../../../packages/db/src/offers/postgresOfferRepository.ts";
import { startTestDatabase, TEST_DATABASE_STARTUP_TIMEOUT_MS, type TestDatabase } from "../support/testDatabase.ts";

function buildNewOffer(overrides: Partial<NewOffer> = {}): NewOffer {
  return {
    title: "Développeur TypeScript H/F",
    companyName: "Acme SAS",
    city: "Lyon",
    status: "to_qualify",
    firstPublishedAt: new Date("2026-12-01T08:30:00Z"),
    channels: [
      {
        sourceName: "welcome-to-the-jungle",
        url: "https://www.welcometothejungle.com/fr/companies/acme/jobs/developpeur-typescript",
        publishedAt: new Date("2026-12-01T08:30:00Z"),
      },
    ],
    ...overrides,
  };
}

const typeScriptAtAcmeInLyonKey = buildOfferIdentityKey({
  title: "developpeur typescript",
  companyName: "ACME",
  city: "lyon",
});

describe("PostgresOfferRepository contract types and compensation", () => {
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

  it("stores an offer open to freelance or a permanent contract, with both a yearly salary and a daily rate", async () => {
    const repository = createRepository();
    const newOffer = buildNewOffer({
      contractTypes: ["freelance", "permanent"],
      yearlySalary: { minimum: 45000, maximum: 55000 },
      dailyRate: { minimum: 450, maximum: 550 },
      compensationRawText: "45-55 k€ brut/an en CDI ou 450-550 €/jour en freelance",
    });

    const insertedOffer = await repository.insertOffer(newOffer);
    const foundOffers = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(foundOffers).toEqual([{ ...newOffer, id: insertedOffer.id }]);
  });

  it("keeps a compensation range that has only one bound", async () => {
    const repository = createRepository();
    await repository.insertOffer(buildNewOffer({ contractTypes: ["freelance"], dailyRate: { minimum: 500 } }));

    const [foundOffer] = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(foundOffer?.dailyRate).toEqual({ minimum: 500 });
    expect(foundOffer?.yearlySalary).toBeUndefined();
  });

  it("leaves contract types and compensation unknown when the offer was collected without them", async () => {
    const repository = createRepository();
    await repository.insertOffer(buildNewOffer());

    const [foundOffer] = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(foundOffer?.contractTypes).toBeUndefined();
    expect(foundOffer?.yearlySalary).toBeUndefined();
    expect(foundOffer?.dailyRate).toBeUndefined();
    expect(foundOffer?.compensationRawText).toBeUndefined();
  });

  it("saves the contract types and compensation found during qualification, replacing the previous ones", async () => {
    const repository = createRepository();
    const insertedOffer = await repository.insertOffer(buildNewOffer({ contractTypes: ["permanent"] }));

    await repository.saveOffer({
      ...insertedOffer,
      contractTypes: ["fixed_term", "freelance"],
      yearlySalary: { minimum: 42000, maximum: 48000 },
      dailyRate: { maximum: 520 },
      compensationRawText: "CDD 42-48 k€ ou freelance jusqu'à 520 €/jour",
    });
    const [savedOffer] = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(savedOffer?.contractTypes).toEqual(["fixed_term", "freelance"]);
    expect(savedOffer?.yearlySalary).toEqual({ minimum: 42000, maximum: 48000 });
    expect(savedOffer?.dailyRate).toEqual({ maximum: 520 });
    expect(savedOffer?.compensationRawText).toBe("CDD 42-48 k€ ou freelance jusqu'à 520 €/jour");
  });
});
