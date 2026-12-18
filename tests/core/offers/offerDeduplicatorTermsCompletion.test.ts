import { describe, expect, it } from "vitest";
import type { CollectedOffer, DeduplicationOutcome, StoredOffer } from "../../../packages/core/src/offers/offer.ts";
import { OfferDeduplicator } from "../../../packages/core/src/offers/offerDeduplicator.ts";

function buildCollectedOffer(overrides: Partial<CollectedOffer> = {}): CollectedOffer {
  return {
    title: "Développeur TypeScript",
    companyName: "Acme",
    city: "Lyon",
    channel: {
      sourceName: "france-travail",
      url: "https://candidat.francetravail.fr/offres/recherche/detail/123ABC",
      publishedAt: new Date("2026-12-03T00:00:00Z"),
    },
    ...overrides,
  };
}

function buildStoredOffer(overrides: Partial<StoredOffer> = {}): StoredOffer {
  return {
    id: "offer-1",
    title: "Développeur TypeScript",
    companyName: "Acme",
    city: "Lyon",
    status: "to_review",
    firstPublishedAt: new Date("2026-12-01T00:00:00Z"),
    channels: [
      {
        sourceName: "welcome-to-the-jungle",
        url: "https://www.welcometothejungle.com/fr/companies/acme/jobs/developpeur-typescript",
        publishedAt: new Date("2026-12-01T00:00:00Z"),
      },
    ],
    ...overrides,
  };
}

function extractMergedOffer(outcome: DeduplicationOutcome): StoredOffer {
  if (!outcome.isDuplicate) {
    throw new Error("Expected the collected offer to be detected as a duplicate");
  }
  return outcome.mergedOffer;
}

describe("OfferDeduplicator completion of contract types and compensation", () => {
  const deduplicator = new OfferDeduplicator();

  it("fills in the contract types and compensation the existing offer does not have yet", () => {
    const existingOffer = buildStoredOffer();
    const collectedOffer = buildCollectedOffer({
      contractTypes: ["permanent", "freelance"],
      yearlySalary: { minimum: 45000, maximum: 55000 },
      dailyRate: { minimum: 450 },
      compensationRawText: "45-55 k€ brut/an en CDI ou à partir de 450 €/jour en freelance",
    });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.contractTypes).toEqual(["permanent", "freelance"]);
    expect(mergedOffer.yearlySalary).toEqual({ minimum: 45000, maximum: 55000 });
    expect(mergedOffer.dailyRate).toEqual({ minimum: 450 });
    expect(mergedOffer.compensationRawText).toBe("45-55 k€ brut/an en CDI ou à partir de 450 €/jour en freelance");
  });

  it("never overwrites contract types or compensation the existing offer already has", () => {
    const existingOffer = buildStoredOffer({
      contractTypes: ["permanent"],
      yearlySalary: { minimum: 48000, maximum: 52000 },
      compensationRawText: "48-52 k€",
    });
    const collectedOffer = buildCollectedOffer({
      contractTypes: ["fixed_term"],
      yearlySalary: { minimum: 40000, maximum: 45000 },
      compensationRawText: "40-45 k€",
    });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.contractTypes).toEqual(["permanent"]);
    expect(mergedOffer.yearlySalary).toEqual({ minimum: 48000, maximum: 52000 });
    expect(mergedOffer.compensationRawText).toBe("48-52 k€");
  });

  it("completes each missing field independently of the ones already known", () => {
    const existingOffer = buildStoredOffer({ contractTypes: ["freelance"] });
    const collectedOffer = buildCollectedOffer({
      contractTypes: ["permanent"],
      dailyRate: { minimum: 500, maximum: 600 },
    });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.contractTypes).toEqual(["freelance"]);
    expect(mergedOffer.dailyRate).toEqual({ minimum: 500, maximum: 600 });
  });

  it("treats an empty contract type list on the existing offer as unknown and fills it", () => {
    const existingOffer = buildStoredOffer({ contractTypes: [] });
    const collectedOffer = buildCollectedOffer({ contractTypes: ["fixed_term"] });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.contractTypes).toEqual(["fixed_term"]);
  });

  it("leaves the fields unknown when neither offer knows them", () => {
    const existingOffer = buildStoredOffer();
    const collectedOffer = buildCollectedOffer();

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.contractTypes).toBeUndefined();
    expect(mergedOffer.yearlySalary).toBeUndefined();
    expect(mergedOffer.dailyRate).toBeUndefined();
    expect(mergedOffer.compensationRawText).toBeUndefined();
  });
});
