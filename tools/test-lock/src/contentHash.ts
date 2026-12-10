import { createHash } from "node:crypto";

export function computeContentHash(fileContent: string): string {
  const normalizedContent = fileContent.replace(/\r\n/g, "\n");
  return createHash("sha256").update(normalizedContent).digest("hex");
}
