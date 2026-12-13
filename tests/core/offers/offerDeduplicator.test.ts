import { describe, expect, it } from "vitest";
import type { CollectedOffer, DeduplicationOutcome, StoredOffer } from "../../../packages/core/src/offers/offer.ts";
import { OfferDeduplicator } from "../../../packages/core/src/offers/offerDeduplicator.ts";

function buildCollectedOffer(overrides: Partial<CollectedOffer> = {}): CollectedOffer {
  return {
    title: "Développeur TypeScript",
    companyName: "Acme",
    city: "Lyon",
    channel: {
      sourceName: "welcome-to-the-jungle",
      url: "https://www.welcometothejungle.com/fr/companies/acme/jobs/developpeur-typescript",
      publishedAt: new Date("2026-12-01T00:00:00Z"),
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

describe("OfferDeduplicator", () => {
  const deduplicator = new OfferDeduplicator();

  it("treats two offers with the same company, title and city as the same offer", () => {
    const existingOffer = buildStoredOffer();
    const collectedOffer = buildCollectedOffer();

    const outcome = deduplicator.deduplicate(collectedOffer, [existingOffer]);

    expect(outcome.isDuplicate).toBe(true);
  });

  it("ignores case, accents and extra spaces when comparing", () => {
    const existingOffer = buildStoredOffer({
      title: "Développeur TypeScript",
      companyName: "Acme",
      city: "Saint-Étienne",
    });
    const collectedOffer = buildCollectedOffer({
      title: "  DEVELOPPEUR   typescript ",
      companyName: "ACME ",
      city: "saint-etienne",
    });

    const outcome = deduplicator.deduplicate(collectedOffer, [existingOffer]);

    expect(outcome.isDuplicate).toBe(true);
  });

  it('ignores gender markers in titles such as "H/F", "F/H" and "(M/W)"', () => {
    const existingOffer = buildStoredOffer({ title: "Développeur TypeScript" });
    const titlesWithGenderMarkers = [
      "Développeur TypeScript H/F",
      "Développeur TypeScript F/H",
      "Développeur TypeScript (H/F)",
      "Développeur TypeScript - H/F",
      "Développeur TypeScript (M/W)",
    ];

    const outcomes = titlesWithGenderMarkers.map((titleWithGenderMarker) =>
      deduplicator.deduplicate(buildCollectedOffer({ title: titleWithGenderMarker }), [existingOffer]),
    );

    expect(outcomes.map((outcome) => outcome.isDuplicate)).toEqual([true, true, true, true, true]);
  });

  it('ignores company legal suffixes such as "SAS", "SA" and "SARL"', () => {
    const existingOffer = buildStoredOffer({ companyName: "Acme" });
    const companyNamesWithLegalSuffixes = ["Acme SAS", "Acme SA", "ACME SARL"];

    const outcomes = companyNamesWithLegalSuffixes.map((companyNameWithLegalSuffix) =>
      deduplicator.deduplicate(buildCollectedOffer({ companyName: companyNameWithLegalSuffix }), [existingOffer]),
    );

    expect(outcomes.map((outcome) => outcome.isDuplicate)).toEqual([true, true, true]);
  });

  it("treats offers with different cities as different offers", () => {
    const existingOffer = buildStoredOffer({ city: "Lyon" });
    const collectedOffer = buildCollectedOffer({ city: "Paris" });

    const outcome = deduplicator.deduplicate(collectedOffer, [existingOffer]);

    expect(outcome.isDuplicate).toBe(false);
  });

  it("treats offers from different companies as different offers", () => {
    const existingOffer = buildStoredOffer({ companyName: "Acme" });
    const collectedOffer = buildCollectedOffer({ companyName: "Globex" });

    const outcome = deduplicator.deduplicate(collectedOffer, [existingOffer]);

    expect(outcome.isDuplicate).toBe(false);
  });

  it("merges a duplicate into the existing offer by adding its channel instead of creating a new offer", () => {
    const existingOffer = buildStoredOffer();
    const franceTravailChannel = {
      sourceName: "france-travail",
      url: "https://candidat.francetravail.fr/offres/recherche/detail/123ABC",
      publishedAt: new Date("2026-12-03T00:00:00Z"),
    };
    const collectedOffer = buildCollectedOffer({ channel: franceTravailChannel });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.id).toBe(existingOffer.id);
    expect(mergedOffer.channels).toEqual([...existingOffer.channels, franceTravailChannel]);
  });

  it("keeps the earliest publication date as the reference date when merging", () => {
    const existingOffer = buildStoredOffer({ firstPublishedAt: new Date("2026-12-05T00:00:00Z") });
    const earlierPublicationDate = new Date("2026-11-28T00:00:00Z");
    const collectedOffer = buildCollectedOffer({
      channel: {
        sourceName: "linkedin-alert",
        url: "https://www.linkedin.com/jobs/view/4000000000",
        publishedAt: earlierPublicationDate,
      },
    });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [existingOffer]));

    expect(mergedOffer.firstPublishedAt).toEqual(earlierPublicationDate);
  });

  it("still detects a duplicate when the existing offer was rejected", () => {
    const rejectedOffer = buildStoredOffer({ status: "rejected_manually" });
    const collectedOffer = buildCollectedOffer({
      channel: {
        sourceName: "hellowork",
        url: "https://www.hellowork.com/fr-fr/emplois/12345.html",
        publishedAt: new Date("2026-12-04T00:00:00Z"),
      },
    });

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedOffer, [rejectedOffer]));

    expect(mergedOffer.status).toBe("rejected_manually");
  });

  it("does not add the same channel twice when an offer is collected again from the same source", () => {
    const existingOffer = buildStoredOffer();
    const collectedAgainOffer = buildCollectedOffer();

    const mergedOffer = extractMergedOffer(deduplicator.deduplicate(collectedAgainOffer, [existingOffer]));

    expect(mergedOffer.channels).toEqual(existingOffer.channels);
  });
});
