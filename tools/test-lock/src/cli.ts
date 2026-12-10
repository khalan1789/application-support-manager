/**
 * Command-line entry point of the test lock (docs/RULES.md, rule 2).
 * Thin I/O wiring around the tested modules: no business rule lives here.
 *
 *   test-lock lock <files...>   lock validated test files (after the user's approval)
 *   test-lock unlock <files...> unlock files (reserved to the user)
 *   test-lock verify            fail if a locked file changed or disappeared (CI)
 *   test-lock guard             Claude Code PreToolUse hook: reads the tool call on stdin
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateFileEdit, evaluateShellCommand, type GuardDecision } from "./editGuard.ts";
import { findLockViolations, lockFiles, unlockFiles, type LockRegistry, type TextFileReader } from "./lockRegistry.ts";
import { LOCK_REGISTRY_FILE_NAME, toRepositoryRelativePath } from "./repositoryPaths.ts";

const HOOK_BLOCKING_EXIT_CODE = 2;
const repositoryRootPath = fileURLToPath(new URL("../../..", import.meta.url));
const registryFilePath = path.join(repositoryRootPath, LOCK_REGISTRY_FILE_NAME);

const repositoryFileReader: TextFileReader = {
  readTextFile(relativePath) {
    const absolutePath = path.join(repositoryRootPath, relativePath);
    return existsSync(absolutePath) ? readFileSync(absolutePath, "utf8") : undefined;
  },
};

function readRegistry(): LockRegistry {
  if (!existsSync(registryFilePath)) {
    return {};
  }
  return JSON.parse(readFileSync(registryFilePath, "utf8")) as LockRegistry;
}

function writeRegistry(registry: LockRegistry): void {
  const sortedEntries = Object.entries(registry).sort(([leftPath], [rightPath]) => leftPath.localeCompare(rightPath));
  writeFileSync(registryFilePath, `${JSON.stringify(Object.fromEntries(sortedEntries), null, 2)}\n`);
}

function toRelativePaths(filePaths: readonly string[]): string[] {
  return filePaths.map((filePath) =>
    toRepositoryRelativePath(path.resolve(filePath), repositoryRootPath),
  );
}

function verifyCommand(): number {
  const violations = findLockViolations(readRegistry(), repositoryFileReader);
  for (const violation of violations) {
    console.error(`Locked test ${violation.reason}: ${violation.relativePath}`);
  }
  if (violations.length > 0) {
    return 1;
  }
  console.log("All locked tests are unchanged.");
  return 0;
}

function lockCommand(filePaths: readonly string[]): number {
  const registry = readRegistry();
  const violations = findLockViolations(registry, repositoryFileReader);
  if (violations.length > 0) {
    // Re-locking would silently accept a modified locked test.
    console.error("Refusing to lock while locked tests are modified; run verify.");
    return 1;
  }
  const relativePaths = toRelativePaths(filePaths);
  writeRegistry(lockFiles(registry, relativePaths, repositoryFileReader));
  console.log(`Locked: ${relativePaths.join(", ")}`);
  return 0;
}

function unlockCommand(filePaths: readonly string[]): number {
  const relativePaths = toRelativePaths(filePaths);
  writeRegistry(unlockFiles(readRegistry(), relativePaths));
  console.log(`Unlocked: ${relativePaths.join(", ")}`);
  return 0;
}

interface HookToolCall {
  tool_input?: { file_path?: string; notebook_path?: string; command?: string };
}

function evaluateHookToolCall(hookToolCall: HookToolCall): GuardDecision {
  const toolInput = hookToolCall.tool_input ?? {};
  const targetFilePath = toolInput.file_path ?? toolInput.notebook_path;
  if (targetFilePath !== undefined) {
    return evaluateFileEdit({ targetFilePath, repositoryRootPath, registry: readRegistry() });
  }
  if (toolInput.command !== undefined) {
    return evaluateShellCommand(toolInput.command);
  }
  return { isAllowed: true };
}

function guardCommand(): number {
  const hookToolCall = JSON.parse(readFileSync(0, "utf8")) as HookToolCall;
  const guardDecision = evaluateHookToolCall(hookToolCall);
  if (guardDecision.isAllowed) {
    return 0;
  }
  console.error(`[test-lock] ${guardDecision.reason ?? "Blocked."}`);
  return HOOK_BLOCKING_EXIT_CODE;
}

function runCommand(commandName: string | undefined, commandArguments: readonly string[]): number {
  switch (commandName) {
    case "verify":
      return verifyCommand();
    case "lock":
      return lockCommand(commandArguments);
    case "unlock":
      return unlockCommand(commandArguments);
    case "guard":
      return guardCommand();
    default:
      console.error("Usage: test-lock <lock|unlock|verify|guard> [files...]");
      return 1;
  }
}

const [commandName, ...commandArguments] = process.argv.slice(2);
try {
  process.exitCode = runCommand(commandName, commandArguments);
} catch (commandError) {
  console.error(commandError instanceof Error ? commandError.message : commandError);
  process.exitCode = 1;
}
