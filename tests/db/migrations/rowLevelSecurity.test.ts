import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migrationsDirectoryPath = fileURLToPath(new URL("../../../packages/db/migrations", import.meta.url));

const CREATE_TABLE_PATTERN = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?\w+"?\.)?"?(\w+)"?/gi;
const ENABLE_ROW_LEVEL_SECURITY_PATTERN =
  /ALTER\s+TABLE\s+(?:ONLY\s+)?(?:"?\w+"?\.)?"?(\w+)"?\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi;

function readAllMigrationSql(): string {
  return readdirSync(migrationsDirectoryPath)
    .filter((fileName) => fileName.endsWith(".sql"))
    .map((fileName) => readFileSync(join(migrationsDirectoryPath, fileName), "utf8"))
    .join("\n");
}

function matchTableNames(migrationSql: string, tablePattern: RegExp): string[] {
  return [...migrationSql.matchAll(tablePattern)].map((tableMatch) => tableMatch[1] ?? "");
}

describe("row level security (Supabase exposes the public schema through its REST API)", () => {
  it("enables row level security on every table, so the public API key cannot read anything", () => {
    const migrationSql = readAllMigrationSql();
    const createdTableNames = matchTableNames(migrationSql, CREATE_TABLE_PATTERN);
    const protectedTableNames = new Set(matchTableNames(migrationSql, ENABLE_ROW_LEVEL_SECURITY_PATTERN));

    const unprotectedTableNames = createdTableNames.filter((tableName) => !protectedTableNames.has(tableName));

    expect(createdTableNames.length).toBeGreaterThan(0);
    expect(unprotectedTableNames).toEqual([]);
  });
});
