import { ESLint } from "eslint";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repositoryRootPath = fileURLToPath(new URL("../../..", import.meta.url));
const linter = new ESLint({ cwd: repositoryRootPath });

async function findViolatedRuleIds(sourceCode: string): Promise<string[]> {
  const [lintResult] = await linter.lintText(sourceCode, { filePath: "naming-rules-sample.ts" });
  return (lintResult?.messages ?? []).map((lintMessage) => lintMessage.ruleId ?? "parse-error");
}

describe("naming rules (docs/RULES.md rules 4 and 5)", () => {
  it("rejects a single-letter loop index", async () => {
    const violatedRuleIds = await findViolatedRuleIds(
      "export function countOffers(offerTitles: string[]): number {\n" +
        "  let offerCount = 0;\n" +
        "  for (let i = 0; i < offerTitles.length; i++) { offerCount += 1; }\n" +
        "  return offerCount;\n" +
        "}\n",
    );

    expect(violatedRuleIds).toContain("id-length");
  });

  it("accepts an explicit loop index name", async () => {
    const violatedRuleIds = await findViolatedRuleIds(
      "export function countOffers(offerTitles: string[]): number {\n" +
        "  let offerCount = 0;\n" +
        "  for (let offerIndex = 0; offerIndex < offerTitles.length; offerIndex++) { offerCount += 1; }\n" +
        "  return offerCount;\n" +
        "}\n",
    );

    expect(violatedRuleIds).toEqual([]);
  });

  it.each(["data", "tmp", "res"])("rejects the vague variable name %s", async (vagueName) => {
    const violatedRuleIds = await findViolatedRuleIds(`export const ${vagueName} = "offer";\n`);

    expect(violatedRuleIds).toContain("id-denylist");
  });

  it("rejects a boolean variable without a question-like prefix", async () => {
    const violatedRuleIds = await findViolatedRuleIds("export const remote: boolean = true;\n");

    expect(violatedRuleIds).toContain("@typescript-eslint/naming-convention");
  });

  it("accepts a boolean variable prefixed with is", async () => {
    const violatedRuleIds = await findViolatedRuleIds("export const isRemoteFriendly: boolean = true;\n");

    expect(violatedRuleIds).toEqual([]);
  });
});
