import { describe, expect, it } from "vitest";
import { computeContentHash } from "../../../tools/test-lock/src/contentHash.ts";

describe("computeContentHash", () => {
  it("returns the same hash for identical content", () => {
    const fileContent = 'it("works", () => {});\n';

    expect(computeContentHash(fileContent)).toBe(computeContentHash(fileContent));
  });

  it("returns a different hash when the content differs", () => {
    const originalContent = "expect(score).toBe(80);\n";
    const tamperedContent = "expect(score).toBe(81);\n";

    expect(computeContentHash(originalContent)).not.toBe(computeContentHash(tamperedContent));
  });

  it("ignores line ending differences between Windows and Unix", () => {
    const unixContent = "line one\nline two\n";
    const windowsContent = "line one\r\nline two\r\n";

    expect(computeContentHash(windowsContent)).toBe(computeContentHash(unixContent));
  });

  it("returns a sha256 hexadecimal digest", () => {
    expect(computeContentHash("any content")).toMatch(/^[0-9a-f]{64}$/);
  });
});
