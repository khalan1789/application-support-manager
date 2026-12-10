import { computeContentHash } from "./contentHash.ts";
import { isLockableFilePath } from "./repositoryPaths.ts";

export type LockRegistry = Record<string, string>;

export interface TextFileReader {
  readTextFile(relativePath: string): string | undefined;
}

export interface LockViolation {
  relativePath: string;
  reason: "modified" | "deleted";
}

export function lockFiles(
  existingRegistry: LockRegistry,
  relativePaths: readonly string[],
  fileReader: TextFileReader,
): LockRegistry {
  const updatedRegistry: LockRegistry = { ...existingRegistry };

  for (const relativePath of relativePaths) {
    if (!isLockableFilePath(relativePath)) {
      throw new Error(`Cannot lock ${relativePath}: only test files and fixtures can be locked.`);
    }
    const fileContent = fileReader.readTextFile(relativePath);
    if (fileContent === undefined) {
      throw new Error(`Cannot lock ${relativePath}: file does not exist.`);
    }
    updatedRegistry[relativePath] = computeContentHash(fileContent);
  }

  return updatedRegistry;
}

export function unlockFiles(existingRegistry: LockRegistry, relativePaths: readonly string[]): LockRegistry {
  const unlockedPaths = new Set(relativePaths);
  const remainingEntries = Object.entries(existingRegistry).filter(
    ([relativePath]) => !unlockedPaths.has(relativePath),
  );

  return Object.fromEntries(remainingEntries);
}

export function findLockViolations(registry: LockRegistry, fileReader: TextFileReader): LockViolation[] {
  const violations: LockViolation[] = [];

  for (const [relativePath, lockedHash] of Object.entries(registry)) {
    const fileContent = fileReader.readTextFile(relativePath);
    if (fileContent === undefined) {
      violations.push({ relativePath, reason: "deleted" });
    } else if (computeContentHash(fileContent) !== lockedHash) {
      violations.push({ relativePath, reason: "modified" });
    }
  }

  return violations;
}
