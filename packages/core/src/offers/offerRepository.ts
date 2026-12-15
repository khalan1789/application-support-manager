import type { NewOffer, StoredOffer } from "./offer.ts";

/**
 * Port for storing offers of a single user. Offers are never deleted: a rejected offer
 * stays stored so that a later duplicate is merged into it instead of resurfacing.
 */
export interface OfferRepository {
  insertOffer(newOffer: NewOffer): Promise<StoredOffer>;

  /** Every stored offer whose identity key (see buildOfferIdentityKey) equals the given key. */
  findOffersByIdentityKey(identityKey: string): Promise<StoredOffer[]>;

  /** Persists status, first publication date and channels (new channels appended, order kept). */
  saveOffer(storedOffer: StoredOffer): Promise<void>;
}
