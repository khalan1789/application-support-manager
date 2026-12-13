import type { CollectedOffer, DeduplicationOutcome, OfferChannel, StoredOffer } from "./offer.ts";
import { buildOfferIdentityKey } from "./offerIdentity.ts";

function isSameChannel(first: OfferChannel, second: OfferChannel): boolean {
  return first.sourceName === second.sourceName && first.url === second.url;
}

function mergeCollectedChannel(existingOffer: StoredOffer, collectedChannel: OfferChannel): StoredOffer {
  const hasChannelAlready = existingOffer.channels.some((channel) => isSameChannel(channel, collectedChannel));
  const earliestPublicationTime = Math.min(
    existingOffer.firstPublishedAt.getTime(),
    collectedChannel.publishedAt.getTime(),
  );
  return {
    ...existingOffer,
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
    return { isDuplicate: true, mergedOffer: mergeCollectedChannel(matchingOffer, collectedOffer.channel) };
  }
}
