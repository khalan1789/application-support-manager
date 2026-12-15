import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { NewOffer, OfferChannel } from "../../../packages/core/src/offers/offer.ts";
import { buildOfferIdentityKey } from "../../../packages/core/src/offers/offerIdentity.ts";
import { PostgresOfferRepository } from "../../../packages/db/src/offers/postgresOfferRepository.ts";
import { startTestDatabase, TEST_DATABASE_STARTUP_TIMEOUT_MS, type TestDatabase } from "../support/testDatabase.ts";

const welcomeToTheJungleChannel: OfferChannel = {
  sourceName: "welcome-to-the-jungle",
  url: "https://www.welcometothejungle.com/fr/companies/acme/jobs/developpeur-typescript",
  publishedAt: new Date("2026-12-01T08:30:00Z"),
};

const franceTravailChannel: OfferChannel = {
  sourceName: "france-travail",
  url: "https://candidat.francetravail.fr/offres/recherche/detail/123ABC",
  publishedAt: new Date("2026-11-28T00:00:00Z"),
};

function buildNewOffer(overrides: Partial<NewOffer> = {}): NewOffer {
  return {
    title: "Développeur TypeScript H/F",
    companyName: "Acme SAS",
    city: "Lyon",
    status: "to_qualify",
    firstPublishedAt: welcomeToTheJungleChannel.publishedAt,
    channels: [welcomeToTheJungleChannel],
    ...overrides,
  };
}

const typeScriptAtAcmeInLyonKey = buildOfferIdentityKey({
  title: "developpeur typescript",
  companyName: "ACME",
  city: "lyon",
});

describe("PostgresOfferRepository", () => {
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

  it("inserts an offer with its channels and finds it back by its identity key", async () => {
    const repository = createRepository();
    const newOffer = buildNewOffer();

    const insertedOffer = await repository.insertOffer(newOffer);
    const foundOffers = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(foundOffers).toEqual([{ ...newOffer, id: insertedOffer.id }]);
  });

  it("gives each inserted offer its own id", async () => {
    const repository = createRepository();

    const firstOffer = await repository.insertOffer(buildNewOffer({ title: "Développeur React" }));
    const secondOffer = await repository.insertOffer(buildNewOffer({ title: "Développeur Node.js" }));

    expect(firstOffer.id).not.toEqual(secondOffer.id);
  });

  it("returns no offer when no stored offer has the identity key", async () => {
    const repository = createRepository();
    await repository.insertOffer(buildNewOffer({ companyName: "Globex" }));

    const foundOffers = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(foundOffers).toEqual([]);
  });

  it("saves a merged offer by adding its new channel and keeping the existing ones in order", async () => {
    const repository = createRepository();
    const insertedOffer = await repository.insertOffer(buildNewOffer());

    await repository.saveOffer({
      ...insertedOffer,
      channels: [welcomeToTheJungleChannel, franceTravailChannel],
    });
    const [savedOffer] = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(savedOffer?.channels).toEqual([welcomeToTheJungleChannel, franceTravailChannel]);
  });

  it("saves a status change and an earlier first publication date", async () => {
    const repository = createRepository();
    const insertedOffer = await repository.insertOffer(buildNewOffer());

    await repository.saveOffer({
      ...insertedOffer,
      status: "rejected_manually",
      firstPublishedAt: franceTravailChannel.publishedAt,
    });
    const [savedOffer] = await repository.findOffersByIdentityKey(typeScriptAtAcmeInLyonKey);

    expect(savedOffer?.status).toBe("rejected_manually");
    expect(savedOffer?.firstPublishedAt).toEqual(franceTravailChannel.publishedAt);
  });
});
