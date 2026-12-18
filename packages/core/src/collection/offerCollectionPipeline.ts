import type { CollectedOffer, NewOffer } from "../offers/offer.ts";
import type { OfferDeduplicator } from "../offers/offerDeduplicator.ts";
import { buildOfferIdentityKey } from "../offers/offerIdentity.ts";
import type { OfferRepository } from "../offers/offerRepository.ts";
import type { TitlePrefilter } from "../prefilter/titlePrefilter.ts";
import type { Clock } from "../time/clock.ts";
import type { JobSource } from "./jobSource.ts";

export type SourceCollectionReport = {
  sourceName: string;
  collectedOfferCount: number;
  queuedOfferCount: number;
  autoRejectedOfferCount: number;
  mergedOfferCount: number;
  errorMessage?: string;
};

export type CollectionReport = {
  startedAt: Date;
  finishedAt: Date;
  sourceReports: SourceCollectionReport[];
};

export type OfferCollectionPipelineDependencies = {
  jobSources: readonly JobSource[];
  offerRepository: OfferRepository;
  titlePrefilter: TitlePrefilter;
  offerDeduplicator: OfferDeduplicator;
  clock: Clock;
};

type OfferOutcome = "queued" | "autoRejected" | "merged";

function buildEmptySourceReport(sourceName: string): SourceCollectionReport {
  return { sourceName, collectedOfferCount: 0, queuedOfferCount: 0, autoRejectedOfferCount: 0, mergedOfferCount: 0 };
}

function describeError(caughtValue: unknown): string {
  return caughtValue instanceof Error ? caughtValue.message : String(caughtValue);
}

function buildNewOffer(collectedOffer: CollectedOffer): NewOffer {
  const { channel, ...offerFields } = collectedOffer;
  return {
    ...offerFields,
    status: "to_qualify",
    firstPublishedAt: channel.publishedAt,
    channels: [channel],
  };
}

export class OfferCollectionPipeline {
  private readonly dependencies: OfferCollectionPipelineDependencies;

  constructor(dependencies: OfferCollectionPipelineDependencies) {
    this.dependencies = dependencies;
  }

  async collect(): Promise<CollectionReport> {
    const startedAt = this.dependencies.clock.now();
    const sourceReports: SourceCollectionReport[] = [];
    for (const jobSource of this.dependencies.jobSources) {
      sourceReports.push(await this.collectFromSource(jobSource));
    }
    return { startedAt, finishedAt: this.dependencies.clock.now(), sourceReports };
  }

  private async collectFromSource(jobSource: JobSource): Promise<SourceCollectionReport> {
    let collectedOffers: CollectedOffer[];
    try {
      collectedOffers = await jobSource.fetchOffers();
    } catch (caughtValue) {
      return { ...buildEmptySourceReport(jobSource.name), errorMessage: describeError(caughtValue) };
    }

    const sourceReport = buildEmptySourceReport(jobSource.name);
    sourceReport.collectedOfferCount = collectedOffers.length;
    for (const collectedOffer of collectedOffers) {
      const outcome = await this.processCollectedOffer(collectedOffer);
      if (outcome === "queued") {
        sourceReport.queuedOfferCount += 1;
      } else if (outcome === "autoRejected") {
        sourceReport.autoRejectedOfferCount += 1;
      } else {
        sourceReport.mergedOfferCount += 1;
      }
    }
    return sourceReport;
  }

  private async processCollectedOffer(collectedOffer: CollectedOffer): Promise<OfferOutcome> {
    const { offerRepository, offerDeduplicator, titlePrefilter } = this.dependencies;
    const candidateOffers = await offerRepository.findOffersByIdentityKey(buildOfferIdentityKey(collectedOffer));
    const deduplication = offerDeduplicator.deduplicate(collectedOffer, candidateOffers);
    if (deduplication.isDuplicate) {
      await offerRepository.saveOffer(deduplication.mergedOffer);
      return "merged";
    }

    const newOffer = buildNewOffer(collectedOffer);
    const prefilterResult = titlePrefilter.evaluate(collectedOffer.title);
    if (prefilterResult.isRejected) {
      await offerRepository.insertOffer({
        ...newOffer,
        status: "rejected_auto",
        rejectionReason: { code: "excluded_title_keyword", detail: prefilterResult.rejectionKeyword },
      });
      return "autoRejected";
    }
    await offerRepository.insertOffer(newOffer);
    return "queued";
  }
}
