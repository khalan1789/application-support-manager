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

/** Where the work is done; an unknown policy is simply absent. */
export type RemoteWorkPolicy = "full_remote" | "hybrid" | "on_site";

export type AmountRange = { minimum?: number; maximum?: number };

/** Optional details (contract types, compensation, description, remote work): each stays unknown until a source or the qualification provides it. */
type OfferTerms = {
  contractTypes?: ContractType[];
  yearlySalary?: AmountRange;
  dailyRate?: AmountRange;
  compensationRawText?: string;
  description?: string;
  remoteWorkPolicy?: RemoteWorkPolicy;
};

export type CollectedOffer = OfferTerms & {
  title: string;
  companyName: string;
  city: string;
  channel: OfferChannel;
};

export type RejectionReasonCode = "excluded_title_keyword";

/** Why an offer was rejected, with an optional detail (e.g. the excluded keyword found in the title). */
export type RejectionReason = { code: RejectionReasonCode; detail?: string };

export type StoredOffer = OfferTerms & {
  id: string;
  rejectionReason?: RejectionReason;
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
