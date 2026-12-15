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

export type ContractType = "permanent" | "fixed_term" | "freelance";

export type AmountRange = { minimum?: number; maximum?: number };

/** Contract types and compensation are optional: they stay unknown until the offer is qualified. */
type OfferTerms = {
  contractTypes?: ContractType[];
  yearlySalary?: AmountRange;
  dailyRate?: AmountRange;
  compensationRawText?: string;
};

export type CollectedOffer = OfferTerms & {
  title: string;
  companyName: string;
  city: string;
  channel: OfferChannel;
};

export type StoredOffer = OfferTerms & {
  id: string;
  title: string;
  companyName: string;
  city: string;
  status: OfferStatus;
  firstPublishedAt: Date;
  channels: OfferChannel[];
};

/** An offer about to be stored for the first time: the repository assigns its id. */
export type NewOffer = Omit<StoredOffer, "id">;

export type DeduplicationOutcome = { isDuplicate: true; mergedOffer: StoredOffer } | { isDuplicate: false };
