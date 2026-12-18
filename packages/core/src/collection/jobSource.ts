import type { CollectedOffer } from "../offers/offer.ts";

/**
 * A place offers are collected from (API, jobboard, mailbox...).
 * Source parameters such as keywords are given at construction by the composition root.
 */
export interface JobSource {
  readonly name: string;
  fetchOffers(): Promise<CollectedOffer[]>;
}
