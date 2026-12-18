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
        sourceName: "adzuna",
        url: "https://www.adzuna.fr/details/4567890123",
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

describe("OfferDeduplicator completion of description and remote work policy", () => {
  const deduplicator = new OfferDeduplicator();

  it("fills in the description and remote work policy the existing offer does not have yet", () => {
    const existingOffer = buildStoredOffer();
    const collectedOffer = buildCollectedOffer({
      description: "Nous recherchons un développeur TypeScript pour notre équipe produit.",
      remoteWorkPolicy: "hybrid",
    });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.description).toBe("Nous recherchons un développeur TypeScript pour notre équipe produit.");
    expect(mergedOffer.remoteWorkPolicy).toBe("hybrid");
  });

  it("never overwrites the description or remote work policy the existing offer already has", () => {
    const existingOffer = buildStoredOffer({
      description: "Description complète publiée sur Adzuna.",
      remoteWorkPolicy: "full_remote",
    });
    const collectedOffer = buildCollectedOffer({
      description: "Description résumée publiée sur France Travail.",
      remoteWorkPolicy: "on_site",
    });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.description).toBe("Description complète publiée sur Adzuna.");
    expect(mergedOffer.remoteWorkPolicy).toBe("full_remote");
  });

  it("treats a blank description on the existing offer as unknown and fills it", () => {
    const existingOffer = buildStoredOffer({ description: "   " });
    const collectedOffer = buildCollectedOffer({ description: "Poste de développeur back-end Node.js." });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.description).toBe("Poste de développeur back-end Node.js.");
  });

  it("leaves the description and remote work policy unknown when neither offer knows them", () => {
    const existingOffer = buildStoredOffer();
    const collectedOffer = buildCollectedOffer();

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.description).toBeUndefined();
    expect(mergedOffer.remoteWorkPolicy).toBeUndefined();
  });
});
