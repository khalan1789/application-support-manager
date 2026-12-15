import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migrationsDirectoryPath = fileURLToPath(new URL("../../../packages/db/migrations", import.meta.url));

const CREATE_INDEX_PATTERN =
  /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)"?\s+ON\s+(?:ONLY\s+)?(?:"?\w+"?\.)?"?(\w+)"?(?:\s+USING\s+\w+)?\s*\(([^)]*)\)/gi;

type DeclaredIndex = { indexName: string; tableName: string; columnNames: string[] };

function readMigrationFileNames(): string[] {
  return readdirSync(migrationsDirectoryPath).filter((fileName) => fileName.endsWith(".sql"));
}

function parseColumnName(columnDeclaration: string): string {
  const [quotedColumnName = ""] = columnDeclaration.trim().split(/\s+/);
  return quotedColumnName.replace(/"/g, "");
}

function readDeclaredIndexes(): DeclaredIndex[] {
  const migrationSql = readMigrationFileNames()
    .map((fileName) => readFileSync(join(migrationsDirectoryPath, fileName), "utf8"))
    .join("\n");

  return [...migrationSql.matchAll(CREATE_INDEX_PATTERN)].map((indexMatch) => ({
    indexName: indexMatch[1] ?? "",
    tableName: indexMatch[2] ?? "",
    columnNames: (indexMatch[3] ?? "").split(",").map(parseColumnName),
  }));
}

describe("database index naming (docs/RULES.md rule 5)", () => {
  it("has at least one SQL migration", () => {
    expect(readMigrationFileNames().length).toBeGreaterThan(0);
  });

  it("names every index idx_<table>_<columns>", () => {
    const misnamedIndexes = readDeclaredIndexes()
      .map((declaredIndex) => ({
        actualName: declaredIndex.indexName,
        expectedName: ["idx", declaredIndex.tableName, ...declaredIndex.columnNames].join("_"),
      }))
      .filter((namedIndex) => namedIndex.actualName !== namedIndex.expectedName);

    expect(misnamedIndexes).toEqual([]);
  });

  it("indexes offers by identity key, for deduplication", () => {
    const indexNames = readDeclaredIndexes().map((declaredIndex) => declaredIndex.indexName);

    expect(indexNames).toContain("idx_offers_identity_key");
  });

  it("indexes offer sources by offer id", () => {
    const indexNames = readDeclaredIndexes().map((declaredIndex) => declaredIndex.indexName);

    expect(indexNames).toContain("idx_offer_sources_offer_id");
  });
});
