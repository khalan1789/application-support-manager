import { desc, eq } from "drizzle-orm";
import type { CollectionReport } from "../../../core/src/collection/offerCollectionPipeline.ts";
import type { SourceRun, SourceRunRepository } from "../../../core/src/collection/sourceRunRepository.ts";
import type { DatabaseConnection } from "../connection.ts";
import { sourceRuns } from "../schema.ts";

type SourceRunRow = typeof sourceRuns.$inferSelect;

function toSourceRun(sourceRunRow: SourceRunRow): SourceRun {
  const sourceRun: SourceRun = {
    sourceName: sourceRunRow.sourceName,
    startedAt: sourceRunRow.startedAt,
    finishedAt: sourceRunRow.finishedAt,
    collectedOfferCount: sourceRunRow.collectedOfferCount,
    queuedOfferCount: sourceRunRow.queuedOfferCount,
    autoRejectedOfferCount: sourceRunRow.autoRejectedOfferCount,
    mergedOfferCount: sourceRunRow.mergedOfferCount,
  };
  if (sourceRunRow.errorMessage !== null) {
    sourceRun.errorMessage = sourceRunRow.errorMessage;
  }
  return sourceRun;
}

export class PostgresSourceRunRepository implements SourceRunRepository {
  private readonly connection: DatabaseConnection;

  constructor(connection: DatabaseConnection) {
    this.connection = connection;
  }

  async recordCollection(collectionReport: CollectionReport): Promise<void> {
    if (collectionReport.sourceReports.length === 0) {
      return;
    }
    await this.connection.db.insert(sourceRuns).values(
      collectionReport.sourceReports.map((sourceReport) => ({
        sourceName: sourceReport.sourceName,
        startedAt: collectionReport.startedAt,
        finishedAt: collectionReport.finishedAt,
        collectedOfferCount: sourceReport.collectedOfferCount,
        queuedOfferCount: sourceReport.queuedOfferCount,
        autoRejectedOfferCount: sourceReport.autoRejectedOfferCount,
        mergedOfferCount: sourceReport.mergedOfferCount,
        errorMessage: sourceReport.errorMessage ?? null,
      })),
    );
  }

  async listRecentRunsOfSource(sourceName: string, maximumRunCount: number): Promise<SourceRun[]> {
    const sourceRunRows = await this.connection.db
      .select()
      .from(sourceRuns)
      .where(eq(sourceRuns.sourceName, sourceName))
      .orderBy(desc(sourceRuns.startedAt))
      .limit(maximumRunCount);
    return sourceRunRows.map(toSourceRun);
  }
}
