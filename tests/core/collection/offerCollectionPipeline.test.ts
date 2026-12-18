import { describe, expect, it } from "vitest";
import type { JobSource } from "../../../packages/core/src/collection/jobSource.ts";
import { OfferCollectionPipeline } from "../../../packages/core/src/collection/offerCollectionPipeline.ts";
import type { CollectedOffer, NewOffer } from "../../../packages/core/src/offers/offer.ts";
import { OfferDeduplicator } from "../../../packages/core/src/offers/offerDeduplicator.ts";
import { TitlePrefilter } from "../../../packages/core/src/prefilter/titlePrefilter.ts";
import type { Clock } from "../../../packages/core/src/time/clock.ts";
import { InMemoryOfferRepository } from "../support/inMemoryOfferRepository.ts";

class FakeJobSource implements JobSource {
  readonly name: string;
  private readonly offersToReturn: CollectedOffer[];

  constructor(name: string, offersToReturn: CollectedOffer[]) {
    this.name = name;
    this.offersToReturn = offersToReturn;
  }

  fetchOffers(): Promise<CollectedOffer[]> {
    return Promise.resolve(this.offersToReturn);
  }
}

class FailingJobSource implements JobSource {
  readonly name: string;
  private readonly failureMessage: string;

  constructor(name: string, failureMessage: string) {
    this.name = name;
    this.failureMessage = failureMessage;
  }

  fetchOffers(): Promise<CollectedOffer[]> {
    return Promise.reject(new Error(this.failureMessage));
  }
}

/** Returns the given instants one after the other, so that start and end of a collection differ. */
class SequenceClock implements Clock {
  private readonly instants: Date[];
  private nextInstantPosition = 0;

  constructor(instants: Date[]) {
    this.instants = instants;
  }

  now(): Date {
    const instant = this.instants[Math.min(this.nextInstantPosition, this.instants.length - 1)];
    this.nextInstantPosition += 1;
    if (instant === undefined) {
      throw new Error("SequenceClock needs at least one instant");
    }
    return instant;
  }
}

function buildCollectedOffer(sourceName: string, overrides: Partial<CollectedOffer> = {}): CollectedOffer {
  return {
    title: "Développeur TypeScript",
    companyName: "Acme",
    city: "Lyon",
    channel: {
      sourceName,
      url: `https://${sourceName}.example/offers/123`,
      publishedAt: new Date("2026-12-10T09:00:00Z"),
    },
    ...overrides,
  };
}

function buildStoredOfferFields(overrides: Partial<NewOffer> = {}): NewOffer {
  return {
    title: "Développeur TypeScript",
    companyName: "Acme",
    city: "Lyon",
    status: "to_review",
    firstPublishedAt: new Date("2026-12-01T09:00:00Z"),
    channels: [
      {
        sourceName: "welcome-to-the-jungle",
        url: "https://www.welcometothejungle.com/fr/companies/acme/jobs/developpeur-typescript",
        publishedAt: new Date("2026-12-01T09:00:00Z"),
      },
    ],
    ...overrides,
  };
}

function createPipeline(jobSources: JobSource[], offerRepository: InMemoryOfferRepository): OfferCollectionPipeline {
  return new OfferCollectionPipeline({
    jobSources,
    offerRepository,
    titlePrefilter: new TitlePrefilter([{ keyword: "Stage", mode: "blocking" }]),
    offerDeduplicator: new OfferDeduplicator(),
    clock: new SequenceClock([new Date("2026-12-18T06:00:00Z"), new Date("2026-12-18T06:02:30Z")]),
  });
}

describe("OfferCollectionPipeline", () => {
  it("stores a newly collected offer as waiting for qualification, first published on its channel date", async () => {
    const offerRepository = new InMemoryOfferRepository();
    const collectedOffer = buildCollectedOffer("france-travail", {
      description: "Développement d'une API en TypeScript.",
      remoteWorkPolicy: "hybrid",
    });

    await createPipeline([new FakeJobSource("france-travail", [collectedOffer])], offerRepository).collect();

    expect(offerRepository.listAllOffers()).toEqual([
      {
        id: "offer-1",
        title: "Développeur TypeScript",
        companyName: "Acme",
        city: "Lyon",
        status: "to_qualify",
        firstPublishedAt: new Date("2026-12-10T09:00:00Z"),
        channels: [collectedOffer.channel],
        description: "Développement d'une API en TypeScript.",
        remoteWorkPolicy: "hybrid",
      },
    ]);
  });

  it("stores an offer whose title contains a blocking keyword as automatically rejected, with that keyword as the reason", async () => {
    const offerRepository = new InMemoryOfferRepository();
    const collectedOffer = buildCollectedOffer("adzuna", { title: "Stage - Développeur web" });

    await createPipeline([new FakeJobSource("adzuna", [collectedOffer])], offerRepository).collect();

    const [storedOffer] = offerRepository.listAllOffers();
    expect(storedOffer?.status).toBe("rejected_auto");
    expect(storedOffer?.rejectionReason).toEqual({ code: "excluded_title_keyword", detail: "Stage" });
  });

  it("merges a collected offer into the matching stored offer instead of storing it twice", async () => {
    const offerRepository = new InMemoryOfferRepository();
    await offerRepository.insertOffer(buildStoredOfferFields());
    const collectedOffer = buildCollectedOffer("france-travail", { title: "Développeur TypeScript H/F" });

    await createPipeline([new FakeJobSource("france-travail", [collectedOffer])], offerRepository).collect();

    const storedOffers = offerRepository.listAllOffers();
    expect(storedOffers).toHaveLength(1);
    expect(storedOffers[0]?.channels.map((channel) => channel.sourceName)).toEqual([
      "welcome-to-the-jungle",
      "france-travail",
    ]);
  });

  it("keeps the status of a stored offer that a duplicate is merged into, even when its title would now be rejected", async () => {
    const offerRepository = new InMemoryOfferRepository();
    await offerRepository.insertOffer(buildStoredOfferFields({ title: "Stage Développeur TypeScript", status: "validated" }));
    const collectedOffer = buildCollectedOffer("adzuna", { title: "Stage Développeur TypeScript" });

    await createPipeline([new FakeJobSource("adzuna", [collectedOffer])], offerRepository).collect();

    const [storedOffer] = offerRepository.listAllOffers();
    expect(storedOffer?.status).toBe("validated");
    expect(storedOffer?.rejectionReason).toBeUndefined();
  });

  it("stores a single offer when two sources return the same offer during one collection", async () => {
    const offerRepository = new InMemoryOfferRepository();
    const jobSources = [
      new FakeJobSource("france-travail", [buildCollectedOffer("france-travail")]),
      new FakeJobSource("adzuna", [buildCollectedOffer("adzuna", { companyName: "ACME SAS" })]),
    ];

    await createPipeline(jobSources, offerRepository).collect();

    const storedOffers = offerRepository.listAllOffers();
    expect(storedOffers).toHaveLength(1);
    expect(storedOffers[0]?.channels.map((channel) => channel.sourceName)).toEqual(["france-travail", "adzuna"]);
  });

  it("keeps collecting from the other sources when one source fails, and reports that source's error", async () => {
    const offerRepository = new InMemoryOfferRepository();
    const jobSources = [
      new FailingJobSource("france-travail", "HTTP 503 Service Unavailable"),
      new FakeJobSource("adzuna", [buildCollectedOffer("adzuna")]),
    ];

    const collectionReport = await createPipeline(jobSources, offerRepository).collect();

    expect(offerRepository.listAllOffers()).toHaveLength(1);
    expect(collectionReport.sourceReports[0]).toEqual({
      sourceName: "france-travail",
      collectedOfferCount: 0,
      queuedOfferCount: 0,
      autoRejectedOfferCount: 0,
      mergedOfferCount: 0,
      errorMessage: "HTTP 503 Service Unavailable",
    });
  });

  it("reports, for each source, how many offers were collected, queued for qualification, rejected automatically and merged", async () => {
    const offerRepository = new InMemoryOfferRepository();
    await offerRepository.insertOffer(buildStoredOfferFields({ title: "Développeur React", companyName: "Globex" }));
    const adzunaOffers = [
      buildCollectedOffer("adzuna", { title: "Développeur Node.js" }),
      buildCollectedOffer("adzuna", { title: "Développeur Vue.js" }),
      buildCollectedOffer("adzuna", { title: "Stage développeur" }),
      buildCollectedOffer("adzuna", { title: "Développeur React", companyName: "Globex" }),
    ];

    const collectionReport = await createPipeline([new FakeJobSource("adzuna", adzunaOffers)], offerRepository).collect();

    expect(collectionReport).toEqual({
      startedAt: new Date("2026-12-18T06:00:00Z"),
      finishedAt: new Date("2026-12-18T06:02:30Z"),
      sourceReports: [
        {
          sourceName: "adzuna",
          collectedOfferCount: 4,
          queuedOfferCount: 2,
          autoRejectedOfferCount: 1,
          mergedOfferCount: 1,
        },
      ],
    });
  });
});
