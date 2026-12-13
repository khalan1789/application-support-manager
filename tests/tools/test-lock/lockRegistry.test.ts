import { describe, expect, it } from "vitest";
import { computeContentHash } from "../../../tools/test-lock/src/contentHash.ts";
import { findLockViolations, lockFiles, unlockFiles, type LockRegistry, type TextFileReader } from "../../../tools/test-lock/src/lockRegistry.ts";

function createInMemoryFileReader(fileContentsByPath: Record<string, string>): TextFileReader {
  return {
    readTextFile: (relativePath) => fileContentsByPath[relativePath],
  };
}

describe("lockFiles", () => {
  it("records the content hash of each locked test file", () => {
    const fileReader = createInMemoryFileReader({ "core/dedup.test.ts": "dedup test content" });

    const updatedRegistry = lockFiles({}, ["core/dedup.test.ts"], fileReader);

    expect(updatedRegistry).toEqual({ "core/dedup.test.ts": computeContentHash("dedup test content") });
  });

  it("keeps the files that were already locked", () => {
    const existingRegistry: LockRegistry = { "core/old.test.ts": "previous-hash" };
    const fileReader = createInMemoryFileReader({ "core/new.test.ts": "new content" });

    const updatedRegistry = lockFiles(existingRegistry, ["core/new.test.ts"], fileReader);

    expect(updatedRegistry["core/old.test.ts"]).toBe("previous-hash");
    expect(updatedRegistry["core/new.test.ts"]).toBe(computeContentHash("new content"));
  });

  it("does not mutate the registry it receives", () => {
    const existingRegistry: LockRegistry = {};
    const fileReader = createInMemoryFileReader({ "core/dedup.test.ts": "content" });

    lockFiles(existingRegistry, ["core/dedup.test.ts"], fileReader);

    expect(existingRegistry).toEqual({});
  });

  it("refuses to lock a production file", () => {
    const fileReader = createInMemoryFileReader({ "core/dedup.ts": "production code" });

    expect(() => lockFiles({}, ["core/dedup.ts"], fileReader)).toThrow(/core\/dedup\.ts/);
  });

  it("refuses to lock a file that does not exist", () => {
    const fileReader = createInMemoryFileReader({});

    expect(() => lockFiles({}, ["core/missing.test.ts"], fileReader)).toThrow(/core\/missing\.test\.ts/);
  });
});

describe("unlockFiles", () => {
  it("removes the given files from the registry and keeps the others", () => {
    const existingRegistry: LockRegistry = { "core/a.test.ts": "hash-a", "core/b.test.ts": "hash-b" };

    const updatedRegistry = unlockFiles(existingRegistry, ["core/a.test.ts"]);

    expect(updatedRegistry).toEqual({ "core/b.test.ts": "hash-b" });
  });
});

describe("findLockViolations", () => {
  it("reports no violation when every locked file is unchanged", () => {
    const fileReader = createInMemoryFileReader({ "core/a.test.ts": "content a" });
    const registry: LockRegistry = { "core/a.test.ts": computeContentHash("content a") };

    expect(findLockViolations(registry, fileReader)).toEqual([]);
  });

  it("reports a locked file whose content was modified", () => {
    const fileReader = createInMemoryFileReader({ "core/a.test.ts": "tampered content" });
    const registry: LockRegistry = { "core/a.test.ts": computeContentHash("original content") };

    expect(findLockViolations(registry, fileReader)).toEqual([{ relativePath: "core/a.test.ts", reason: "modified" }]);
  });

  it("reports a locked file that was deleted", () => {
    const fileReader = createInMemoryFileReader({});
    const registry: LockRegistry = { "core/a.test.ts": computeContentHash("content") };

    expect(findLockViolations(registry, fileReader)).toEqual([{ relativePath: "core/a.test.ts", reason: "deleted" }]);
  });
});
