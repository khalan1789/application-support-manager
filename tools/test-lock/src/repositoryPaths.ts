export const LOCK_REGISTRY_FILE_NAME = "tests.lock.json";

const TEST_FILE_PATTERN = /\.(test|spec)\.tsx?$/;
const FIXTURE_DIRECTORY_PATTERN = /(^|\/)__fixtures__\//;

function toForwardSlashes(filePath: string): string {
  return filePath.replace(/\\/g, "/");
}

export function toRepositoryRelativePath(targetFilePath: string, repositoryRootPath: string): string {
  const normalizedTargetPath = toForwardSlashes(targetFilePath);
  const normalizedRootPath = toForwardSlashes(repositoryRootPath).replace(/\/+$/, "");
  const rootPrefix = `${normalizedRootPath}/`;
  const isInsideRepository = normalizedTargetPath.toLowerCase().startsWith(rootPrefix.toLowerCase());

  return isInsideRepository ? normalizedTargetPath.slice(rootPrefix.length) : normalizedTargetPath;
}

export function isLockableFilePath(relativePath: string): boolean {
  return TEST_FILE_PATTERN.test(relativePath) || FIXTURE_DIRECTORY_PATTERN.test(relativePath);
}
