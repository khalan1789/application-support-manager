import type { LockRegistry } from "./lockRegistry.ts";
import { LOCK_REGISTRY_FILE_NAME, toRepositoryRelativePath } from "./repositoryPaths.ts";

export interface GuardDecision {
  isAllowed: boolean;
  reason?: string;
}

export interface FileEditRequest {
  targetFilePath: string;
  repositoryRootPath: string;
  registry: LockRegistry;
}

const ALLOWED: GuardDecision = { isAllowed: true };
const UNLOCK_COMMAND_PATTERN = /test-lock\s+unlock\b/;

function block(reason: string): GuardDecision {
  return { isAllowed: false, reason };
}

export function evaluateFileEdit(request: FileEditRequest): GuardDecision {
  const relativePath = toRepositoryRelativePath(request.targetFilePath, request.repositoryRootPath);

  if (relativePath === LOCK_REGISTRY_FILE_NAME) {
    return block(`${LOCK_REGISTRY_FILE_NAME} can only be changed by the user through the test-lock command.`);
  }
  if (Object.hasOwn(request.registry, relativePath)) {
    return block(`${relativePath} is a locked, validated test and must not be modified.`);
  }
  return ALLOWED;
}

export function evaluateShellCommand(shellCommand: string): GuardDecision {
  if (shellCommand.includes(LOCK_REGISTRY_FILE_NAME)) {
    return block(`Commands touching ${LOCK_REGISTRY_FILE_NAME} are forbidden.`);
  }
  if (UNLOCK_COMMAND_PATTERN.test(shellCommand)) {
    return block("test-lock unlock is reserved to the user.");
  }
  return ALLOWED;
}
