import { describe, expect, it } from "vitest";
import { evaluateFileEdit, evaluateShellCommand } from "../../../tools/test-lock/src/editGuard.ts";
import type { LockRegistry } from "../../../tools/test-lock/src/lockRegistry.ts";

const repositoryRootPath = "C:\\dev\\project";
const lockedRegistry: LockRegistry = { "packages/core/src/dedup.test.ts": "locked-hash" };

describe("evaluateFileEdit", () => {
  it("blocks editing a locked test file and names it in the reason", () => {
    const guardDecision = evaluateFileEdit({
      targetFilePath: "C:\\dev\\project\\packages\\core\\src\\dedup.test.ts",
      repositoryRootPath,
      registry: lockedRegistry,
    });

    expect(guardDecision.isAllowed).toBe(false);
    expect(guardDecision.reason).toContain("packages/core/src/dedup.test.ts");
  });

  it("allows editing a test file that is not locked yet, so new tests can be written", () => {
    const guardDecision = evaluateFileEdit({
      targetFilePath: "C:\\dev\\project\\packages\\core\\src\\prefilter.test.ts",
      repositoryRootPath,
      registry: lockedRegistry,
    });

    expect(guardDecision.isAllowed).toBe(true);
  });

  it("allows editing production code", () => {
    const guardDecision = evaluateFileEdit({
      targetFilePath: "C:\\dev\\project\\packages\\core\\src\\dedup.ts",
      repositoryRootPath,
      registry: lockedRegistry,
    });

    expect(guardDecision.isAllowed).toBe(true);
  });

  it("always blocks editing the lock registry itself", () => {
    const guardDecision = evaluateFileEdit({
      targetFilePath: "C:\\dev\\project\\tests.lock.json",
      repositoryRootPath,
      registry: {},
    });

    expect(guardDecision.isAllowed).toBe(false);
  });
});

describe("evaluateShellCommand", () => {
  it("blocks a command that touches the lock registry", () => {
    expect(evaluateShellCommand("echo {} > tests.lock.json").isAllowed).toBe(false);
  });

  it("blocks the unlock command, which is reserved to the user", () => {
    expect(evaluateShellCommand("corepack pnpm test-lock unlock packages/core/src/dedup.test.ts").isAllowed).toBe(
      false,
    );
  });

  it("allows the verify command", () => {
    expect(evaluateShellCommand("corepack pnpm test-lock verify").isAllowed).toBe(true);
  });

  it("allows ordinary commands", () => {
    expect(evaluateShellCommand("corepack pnpm test").isAllowed).toBe(true);
  });
});
