import type { CollectionReport, SourceCollectionReport } from "./offerCollectionPipeline.ts";

/** What happened to one source during one collection, with the start and end of that collection. */
export type SourceRun = SourceCollectionReport & { startedAt: Date; finishedAt: Date };

export interface SourceRunRepository {
  /** Stores one run per source of the collection. */
  recordCollection(collectionReport: CollectionReport): Promise<void>;
  /** Runs of a source, most recent first (by start date), limited to the requested number. */
  listRecentRunsOfSource(sourceName: string, maximumRunCount: number): Promise<SourceRun[]>;
}
