import type { NewOffer, StoredOffer } from "../../../packages/core/src/offers/offer.ts";
import { buildOfferIdentityKey } from "../../../packages/core/src/offers/offerIdentity.ts";
import type { OfferRepository } from "../../../packages/core/src/offers/offerRepository.ts";

/** Test double of the offer repository: keeps offers in memory, in insertion order. */
export class InMemoryOfferRepository implements OfferRepository {
  private readonly storedOffers: StoredOffer[] = [];

  insertOffer(newOffer: NewOffer): Promise<StoredOffer> {
    const offerNumber = String(this.storedOffers.length + 1);
    const storedOffer: StoredOffer = { ...structuredClone(newOffer), id: `offer-${offerNumber}` };
    this.storedOffers.push(storedOffer);
    return Promise.resolve(structuredClone(storedOffer));
  }

  findOffersByIdentityKey(identityKey: string): Promise<StoredOffer[]> {
    return Promise.resolve(
      this.storedOffers
        .filter((storedOffer) => buildOfferIdentityKey(storedOffer) === identityKey)
        .map((storedOffer) => structuredClone(storedOffer)),
    );
  }

  saveOffer(storedOffer: StoredOffer): Promise<void> {
    const offerPosition = this.storedOffers.findIndex((existingOffer) => existingOffer.id === storedOffer.id);
    if (offerPosition === -1) {
      return Promise.reject(new Error(`Unknown offer ${storedOffer.id}`));
    }
    this.storedOffers[offerPosition] = structuredClone(storedOffer);
    return Promise.resolve();
  }

  /** Every stored offer, for assertions. */
  listAllOffers(): StoredOffer[] {
    return this.storedOffers.map((storedOffer) => structuredClone(storedOffer));
  }
}
