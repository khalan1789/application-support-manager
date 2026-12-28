import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { CollectionReport } from "../../../packages/core/src/collection/offerCollectionPipeline.ts";
import { PostgresSourceRunRepository } from "../../../packages/db/src/collection/postgresSourceRunRepository.ts";
import { startTestDatabase, TEST_DATABASE_STARTUP_TIMEOUT_MS, type TestDatabase } from "../support/testDatabase.ts";

function buildCollectionReport(startedAt: Date, overrides: Partial<CollectionReport> = {}): CollectionReport {
  return {
    startedAt,
    finishedAt: new Date(startedAt.getTime() + 150_000),
    sourceReports: [
      {
        sourceName: "france-travail",
        collectedOfferCount: 12,
        queuedOfferCount: 7,
        autoRejectedOfferCount: 3,
        mergedOfferCount: 2,
      },
    ],
    ...overrides,
  };
}

describe("PostgresSourceRunRepository", () => {
  let testDatabase: TestDatabase;

  beforeAll(async () => {
    testDatabase = await startTestDatabase();
  }, TEST_DATABASE_STARTUP_TIMEOUT_MS);

  afterAll(async () => {
    await testDatabase.stop();
  });

  beforeEach(async () => {
    await testDatabase.clearAllTables();
  });

  function createRepository(): PostgresSourceRunRepository {
    return new PostgresSourceRunRepository(testDatabase.connection);
  }

  it("records one run per source of a collection, with its counts and the collection start and end", async () => {
    const repository = createRepository();
    const collectionReport = buildCollectionReport(new Date("2026-12-18T06:00:00Z"), {
      sourceReports: [
        {
          sourceName: "france-travail",
          collectedOfferCount: 12,
          queuedOfferCount: 7,
          autoRejectedOfferCount: 3,
          mergedOfferCount: 2,
        },
        {
          sourceName: "adzuna",
          collectedOfferCount: 5,
          queuedOfferCount: 4,
          autoRejectedOfferCount: 0,
          mergedOfferCount: 1,
        },
      ],
    });

    await repository.recordCollection(collectionReport);
    const adzunaRuns = await repository.listRecentRunsOfSource("adzuna", 10);

    expect(adzunaRuns).toEqual([
      {
        sourceName: "adzuna",
        startedAt: new Date("2026-12-18T06:00:00Z"),
        finishedAt: new Date("2026-12-18T06:02:30Z"),
        collectedOfferCount: 5,
        queuedOfferCount: 4,
        autoRejectedOfferCount: 0,
        mergedOfferCount: 1,
      },
    ]);
  });

  it("records the error message of a source that failed", async () => {
    const repository = createRepository();
    await repository.recordCollection(
      buildCollectionReport(new Date("2026-12-18T06:00:00Z"), {
        sourceReports: [
          {
            sourceName: "remote-ok",
            collectedOfferCount: 0,
            queuedOfferCount: 0,
            autoRejectedOfferCount: 0,
            mergedOfferCount: 0,
            errorMessage: "HTTP 429 Too Many Requests",
          },
        ],
      }),
    );

    const [remoteOkRun] = await repository.listRecentRunsOfSource("remote-ok", 1);

    expect(remoteOkRun?.errorMessage).toBe("HTTP 429 Too Many Requests");
  });

  it("leaves the error message absent for a source that succeeded", async () => {
    const repository = createRepository();
    await repository.recordCollection(buildCollectionReport(new Date("2026-12-18T06:00:00Z")));

    const [franceTravailRun] = await repository.listRecentRunsOfSource("france-travail", 1);

    expect(franceTravailRun).toBeDefined();
    expect(franceTravailRun?.errorMessage).toBeUndefined();
  });

  it("lists the runs of a source from the most recent, keeping only the requested number", async () => {
    const repository = createRepository();
    await repository.recordCollection(buildCollectionReport(new Date("2026-12-18T02:00:00Z")));
    await repository.recordCollection(buildCollectionReport(new Date("2026-12-18T06:00:00Z")));
    await repository.recordCollection(buildCollectionReport(new Date("2026-12-18T04:00:00Z")));

    const franceTravailRuns = await repository.listRecentRunsOfSource("france-travail", 2);

    expect(franceTravailRuns.map((sourceRun) => sourceRun.startedAt)).toEqual([
      new Date("2026-12-18T06:00:00Z"),
      new Date("2026-12-18T04:00:00Z"),
    ]);
  });

  it("returns no run for a source that was never collected", async () => {
    const repository = createRepository();
    await repository.recordCollection(buildCollectionReport(new Date("2026-12-18T06:00:00Z")));

    const neverCollectedRuns = await repository.listRecentRunsOfSource("hellowork", 5);

    expect(neverCollectedRuns).toEqual([]);
  });
});
