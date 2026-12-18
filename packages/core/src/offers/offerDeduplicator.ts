import type { CollectedOffer, DeduplicationOutcome, OfferChannel, StoredOffer } from "./offer.ts";
import { buildOfferIdentityKey } from "./offerIdentity.ts";

function isSameChannel(first: OfferChannel, second: OfferChannel): boolean {
  return first.sourceName === second.sourceName && first.url === second.url;
}

function completeMissingTerms(existingOffer: StoredOffer, collectedOffer: CollectedOffer): Partial<StoredOffer> {
  const hasKnownContractTypes = existingOffer.contractTypes !== undefined && existingOffer.contractTypes.length > 0;
  const completedTerms: Partial<StoredOffer> = {};
  if (!hasKnownContractTypes && collectedOffer.contractTypes !== undefined) {
    completedTerms.contractTypes = collectedOffer.contractTypes;
  }
  if (existingOffer.yearlySalary === undefined && collectedOffer.yearlySalary !== undefined) {
    completedTerms.yearlySalary = collectedOffer.yearlySalary;
  }
  if (existingOffer.dailyRate === undefined && collectedOffer.dailyRate !== undefined) {
    completedTerms.dailyRate = collectedOffer.dailyRate;
  }
  if (existingOffer.compensationRawText === undefined && collectedOffer.compensationRawText !== undefined) {
    completedTerms.compensationRawText = collectedOffer.compensationRawText;
  }
  return completedTerms;
}

function completeMissingDetails(existingOffer: StoredOffer, collectedOffer: CollectedOffer): Partial<StoredOffer> {
  const hasKnownDescription = existingOffer.description !== undefined && existingOffer.description.trim() !== "";
  const completedDetails: Partial<StoredOffer> = {};
  if (!hasKnownDescription && collectedOffer.description !== undefined) {
    completedDetails.description = collectedOffer.description;
  }
  if (existingOffer.remoteWorkPolicy === undefined && collectedOffer.remoteWorkPolicy !== undefined) {
    completedDetails.remoteWorkPolicy = collectedOffer.remoteWorkPolicy;
  }
  return completedDetails;
}

function mergeCollectedChannel(existingOffer: StoredOffer, collectedOffer: CollectedOffer): StoredOffer {
  const collectedChannel = collectedOffer.channel;
  const hasChannelAlready = existingOffer.channels.some((channel) => isSameChannel(channel, collectedChannel));
  const earliestPublicationTime = Math.min(
    existingOffer.firstPublishedAt.getTime(),
    collectedChannel.publishedAt.getTime(),
  );
  return {
    ...existingOffer,
    ...completeMissingTerms(existingOffer, collectedOffer),
    ...completeMissingDetails(existingOffer, collectedOffer),
    firstPublishedAt: new Date(earliestPublicationTime),
    channels: hasChannelAlready ? [...existingOffer.channels] : [...existingOffer.channels, collectedChannel],
  };
}

export class OfferDeduplicator {
  deduplicate(collectedOffer: CollectedOffer, existingOffers: readonly StoredOffer[]): DeduplicationOutcome {
    const collectedKey = buildOfferIdentityKey(collectedOffer);
    const matchingOffer = existingOffers.find((existingOffer) => buildOfferIdentityKey(existingOffer) === collectedKey);
    if (matchingOffer === undefined) {
      return { isDuplicate: false };
    }
    return { isDuplicate: true, mergedOffer: mergeCollectedChannel(matchingOffer, collectedOffer) };
  }
}
