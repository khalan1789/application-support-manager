import { describe, expect, it } from "vitest";
import { isLockableFilePath, LOCK_REGISTRY_FILE_NAME, toRepositoryRelativePath } from "../../../tools/test-lock/src/repositoryPaths.ts";

describe("toRepositoryRelativePath", () => {
  it("converts an absolute Windows path into a forward-slash path relative to the repository root", () => {
    const relativePath = toRepositoryRelativePath(
      "C:\\dev\\project\\packages\\core\\src\\dedup.test.ts",
      "C:\\dev\\project",
    );

    expect(relativePath).toBe("packages/core/src/dedup.test.ts");
  });

  it("converts an absolute Unix path relative to the repository root", () => {
    const relativePath = toRepositoryRelativePath("/home/dev/project/tools/a.test.ts", "/home/dev/project");

    expect(relativePath).toBe("tools/a.test.ts");
  });

  it("keeps an already relative path relative to the repository root", () => {
    expect(toRepositoryRelativePath("packages\\core\\src\\dedup.test.ts", "C:\\dev\\project")).toBe(
      "packages/core/src/dedup.test.ts",
    );
  });

  it("matches the repository root regardless of drive letter case", () => {
    expect(toRepositoryRelativePath("c:\\dev\\project\\a.test.ts", "C:\\dev\\project")).toBe("a.test.ts");
  });
});

describe("isLockableFilePath", () => {
  it.each(["packages/core/src/dedup.test.ts", "apps/web/src/OfferCard.test.tsx", "apps/api/src/routes.spec.ts"])(
    "accepts the test file %s",
    (testFilePath) => {
      expect(isLockableFilePath(testFilePath)).toBe(true);
    },
  );

  it("accepts a fixture file used by tests", () => {
    expect(isLockableFilePath("packages/sources/src/__fixtures__/wttj-search-page.html")).toBe(true);
  });

  it.each(["packages/core/src/dedup.ts", "README.md", "packages/core/src/testUtils.ts"])(
    "rejects the non-test file %s",
    (productionFilePath) => {
      expect(isLockableFilePath(productionFilePath)).toBe(false);
    },
  );

  it("names the lock registry tests.lock.json", () => {
    expect(LOCK_REGISTRY_FILE_NAME).toBe("tests.lock.json");
  });
});
