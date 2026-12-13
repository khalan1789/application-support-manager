export type OfferChannel = {
  sourceName: string;
  url: string;
  publishedAt: Date;
};

export type OfferStatus =
  | "to_qualify"
  | "to_review"
  | "validated"
  | "rejected_auto"
  | "rejected_manually"
  | "snoozed";

export type CollectedOffer = {
  title: string;
  companyName: string;
  city: string;
  channel: OfferChannel;
};

export type StoredOffer = {
  id: string;
  title: string;
  companyName: string;
  city: string;
  status: OfferStatus;
  firstPublishedAt: Date;
  channels: OfferChannel[];
};

export type DeduplicationOutcome = { isDuplicate: true; mergedOffer: StoredOffer } | { isDuplicate: false };
