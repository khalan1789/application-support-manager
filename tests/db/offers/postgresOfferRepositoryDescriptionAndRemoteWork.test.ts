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
        sourceName: "france-travail",
        url: "https://candidat.francetravail.fr/offres/recherche/detail/123ABC",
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

describe("PostgresOfferRepository description and remote work policy", () => {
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

  it("stores the description and remote work policy collected with the offer", async () => {
    const repository = createRepository();
    const newOffer = buildNewOffer({
      description: "Au sein de l'équipe produit, vous développerez notre API en TypeScript.\nTélétravail 3 jours par semaine.",
      remoteWorkPolicy: "hybrid",
    });

    const insertedOffer = await repository.insertOffer(newOffer);
    const foundOffers = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(foundOffers).toEqual([{ ...newOffer, id: insertedOffer.id }]);
  });

  it("leaves the description and remote work policy unknown when the offer was collected without them", async () => {
    const repository = createRepository();
    await repository.insertOffer(buildNewOffer());

    const [foundOffer] = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(foundOffer?.description).toBeUndefined();
    expect(foundOffer?.remoteWorkPolicy).toBeUndefined();
  });

  it("saves a description and remote work policy completed after the offer was first stored", async () => {
    const repository = createRepository();
    const insertedOffer = await repository.insertOffer(buildNewOffer());

    await repository.saveOffer({
      ...insertedOffer,
      description: "Poste en télétravail complet, déplacements trimestriels à Lyon.",
      remoteWorkPolicy: "full_remote",
    });
    const [savedOffer] = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(savedOffer?.description).toBe("Poste en télétravail complet, déplacements trimestriels à Lyon.");
    expect(savedOffer?.remoteWorkPolicy).toBe("full_remote");
  });
});
