import { asc, eq, inArray } from "drizzle-orm";
import type {
  AmountRange,
  ContractType,
  NewOffer,
  OfferChannel,
  OfferStatus,
  RejectionReason,
  RejectionReasonCode,
  RemoteWorkPolicy,
  StoredOffer,
} from "../../../core/src/offers/offer.ts";
import { buildOfferIdentityKey } from "../../../core/src/offers/offerIdentity.ts";
import type { OfferRepository } from "../../../core/src/offers/offerRepository.ts";
import type { DatabaseConnection } from "../connection.ts";
import { offerContractTypes, offers, offerSources } from "../schema.ts";

type OfferRow = typeof offers.$inferSelect;
type OfferSourceRow = typeof offerSources.$inferSelect;
type OfferContractTypeRow = typeof offerContractTypes.$inferSelect;
type CompensationColumns = Pick<
  typeof offers.$inferInsert,
  "yearlySalaryMin" | "yearlySalaryMax" | "dailyRateMin" | "dailyRateMax" | "compensationRawText"
>;
type DetailColumns = Pick<typeof offers.$inferInsert, "description" | "remoteWorkPolicy">;
type RejectionReasonColumns = Pick<typeof offers.$inferInsert, "rejectionReasonCode" | "rejectionReasonDetail">;
type DatabaseTransaction = Parameters<Parameters<DatabaseConnection["db"]["transaction"]>[0]>[0];

export class PostgresOfferRepository implements OfferRepository {
  private readonly connection: DatabaseConnection;

  constructor(connection: DatabaseConnection) {
    this.connection = connection;
  }

  async insertOffer(newOffer: NewOffer): Promise<StoredOffer> {
    const insertedOfferId = await this.connection.db.transaction(async (transaction) => {
      const [insertedRow] = await transaction
        .insert(offers)
        .values({
          title: newOffer.title,
          companyName: newOffer.companyName,
          city: newOffer.city,
          status: newOffer.status,
          firstPublishedAt: newOffer.firstPublishedAt,
          identityKey: buildOfferIdentityKey(newOffer),
          ...toCompensationColumns(newOffer),
          ...toDetailColumns(newOffer),
          ...toRejectionReasonColumns(newOffer),
        })
        .returning({ id: offers.id });
      if (insertedRow === undefined) {
        throw new Error("Offer insertion returned no row");
      }
      await insertContractTypes(transaction, insertedRow.id, newOffer.contractTypes);
      if (newOffer.channels.length > 0) {
        await transaction.insert(offerSources).values(
          newOffer.channels.map((channel, channelPosition) => ({
            offerId: insertedRow.id,
            sourceName: channel.sourceName,
            url: channel.url,
            publishedAt: channel.publishedAt,
            position: channelPosition,
          })),
        );
      }
      return insertedRow.id;
    });

    return { ...newOffer, id: insertedOfferId };
  }

  async findOffersByIdentityKey(identityKey: string): Promise<StoredOffer[]> {
    const offerRows = await this.connection.db
      .select()
      .from(offers)
      .where(eq(offers.identityKey, identityKey));
    if (offerRows.length === 0) {
      return [];
    }
    const offerIds = offerRows.map((offerRow) => offerRow.id);

    const sourceRows = await this.connection.db
      .select()
      .from(offerSources)
      .where(inArray(offerSources.offerId, offerIds))
      .orderBy(asc(offerSources.position));

    const contractTypeRows = await this.connection.db
      .select()
      .from(offerContractTypes)
      .where(inArray(offerContractTypes.offerId, offerIds))
      .orderBy(asc(offerContractTypes.contractTypeCode));

    return offerRows.map((offerRow) => toStoredOffer(offerRow, sourceRows, contractTypeRows));
  }

  async saveOffer(storedOffer: StoredOffer): Promise<void> {
    await this.connection.db.transaction(async (transaction) => {
      await transaction
        .update(offers)
        .set({
          title: storedOffer.title,
          companyName: storedOffer.companyName,
          city: storedOffer.city,
          status: storedOffer.status,
          firstPublishedAt: storedOffer.firstPublishedAt,
          identityKey: buildOfferIdentityKey(storedOffer),
          ...toCompensationColumns(storedOffer),
          ...toDetailColumns(storedOffer),
          ...toRejectionReasonColumns(storedOffer),
          updatedAt: new Date(),
        })
        .where(eq(offers.id, storedOffer.id));

      await transaction.delete(offerContractTypes).where(eq(offerContractTypes.offerId, storedOffer.id));
      await insertContractTypes(transaction, storedOffer.id, storedOffer.contractTypes);

      const storedSourceRows = await transaction
        .select({ sourceName: offerSources.sourceName, url: offerSources.url })
        .from(offerSources)
        .where(eq(offerSources.offerId, storedOffer.id));
      const storedChannelKeys = new Set(
        storedSourceRows.map((sourceRow) => buildChannelKey(sourceRow.sourceName, sourceRow.url)),
      );

      const newChannelRows = storedOffer.channels
        .map((channel, channelPosition) => ({
          offerId: storedOffer.id,
          sourceName: channel.sourceName,
          url: channel.url,
          publishedAt: channel.publishedAt,
          position: channelPosition,
        }))
        .filter((channelRow) => !storedChannelKeys.has(buildChannelKey(channelRow.sourceName, channelRow.url)));
      if (newChannelRows.length > 0) {
        await transaction.insert(offerSources).values(newChannelRows);
      }
    });
  }
}

async function insertContractTypes(
  transaction: DatabaseTransaction,
  offerId: string,
  contractTypeCodes: readonly ContractType[] | undefined,
): Promise<void> {
  if (contractTypeCodes === undefined || contractTypeCodes.length === 0) {
    return;
  }
  await transaction
    .insert(offerContractTypes)
    .values(contractTypeCodes.map((contractTypeCode) => ({ offerId, contractTypeCode })));
}

function toCompensationColumns(compensation: {
  yearlySalary?: AmountRange;
  dailyRate?: AmountRange;
  compensationRawText?: string;
}): CompensationColumns {
  return {
    yearlySalaryMin: compensation.yearlySalary?.minimum ?? null,
    yearlySalaryMax: compensation.yearlySalary?.maximum ?? null,
    dailyRateMin: compensation.dailyRate?.minimum ?? null,
    dailyRateMax: compensation.dailyRate?.maximum ?? null,
    compensationRawText: compensation.compensationRawText ?? null,
  };
}

function toDetailColumns(details: { description?: string; remoteWorkPolicy?: RemoteWorkPolicy }): DetailColumns {
  return {
    description: details.description ?? null,
    remoteWorkPolicy: details.remoteWorkPolicy ?? null,
  };
}

function toRejectionReasonColumns(offer: { rejectionReason?: RejectionReason }): RejectionReasonColumns {
  return {
    rejectionReasonCode: offer.rejectionReason?.code ?? null,
    rejectionReasonDetail: offer.rejectionReason?.detail ?? null,
  };
}

function toRejectionReason(offerRow: OfferRow): RejectionReason | undefined {
  if (offerRow.rejectionReasonCode === null) {
    return undefined;
  }
  return {
    code: offerRow.rejectionReasonCode as RejectionReasonCode,
    ...(offerRow.rejectionReasonDetail === null ? {} : { detail: offerRow.rejectionReasonDetail }),
  };
}

function toAmountRange(minimum: number | null, maximum: number | null): AmountRange | undefined {
  if (minimum === null && maximum === null) {
    return undefined;
  }
  return {
    ...(minimum === null ? {} : { minimum }),
    ...(maximum === null ? {} : { maximum }),
  };
}

function buildChannelKey(sourceName: string, url: string): string {
  return `${sourceName}\n${url}`;
}

function toChannel(sourceRow: OfferSourceRow): OfferChannel {
  return { sourceName: sourceRow.sourceName, url: sourceRow.url, publishedAt: sourceRow.publishedAt };
}

function toStoredOffer(
  offerRow: OfferRow,
  sourceRows: OfferSourceRow[],
  contractTypeRows: OfferContractTypeRow[],
): StoredOffer {
  const contractTypes = contractTypeRows
    .filter((contractTypeRow) => contractTypeRow.offerId === offerRow.id)
    .map((contractTypeRow) => contractTypeRow.contractTypeCode as ContractType);
  return {
    id: offerRow.id,
    title: offerRow.title,
    companyName: offerRow.companyName,
    city: offerRow.city,
    status: offerRow.status as OfferStatus,
    firstPublishedAt: offerRow.firstPublishedAt,
    channels: sourceRows.filter((sourceRow) => sourceRow.offerId === offerRow.id).map(toChannel),
    ...(contractTypes.length > 0 ? { contractTypes } : {}),
    ...toOptionalField("yearlySalary", toAmountRange(offerRow.yearlySalaryMin, offerRow.yearlySalaryMax)),
    ...toOptionalField("dailyRate", toAmountRange(offerRow.dailyRateMin, offerRow.dailyRateMax)),
    ...toOptionalField("compensationRawText", offerRow.compensationRawText ?? undefined),
    ...toOptionalField("description", offerRow.description ?? undefined),
    ...toOptionalField("remoteWorkPolicy", (offerRow.remoteWorkPolicy ?? undefined) as RemoteWorkPolicy | undefined),
    ...toOptionalField("rejectionReason", toRejectionReason(offerRow)),
  };
}

/** With exactOptionalPropertyTypes, an unknown value must be an absent property rather than `undefined`. */
function toOptionalField<FieldName extends string, FieldValue>(
  fieldName: FieldName,
  fieldValue: FieldValue | undefined,
): { [Name in FieldName]?: FieldValue } {
  return (fieldValue === undefined ? {} : { [fieldName]: fieldValue }) as { [Name in FieldName]?: FieldValue };
}
