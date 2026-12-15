import { PostgreSqlContainer } from "@testcontainers/postgresql";
import {
  connectToDatabase,
  migrateDatabase,
  type DatabaseConnection,
} from "../../../packages/db/src/connection.ts";
import { REFERENCE_TABLE_NAMES } from "../../../packages/db/src/schema.ts";

/** Same major version as Supabase's hosted PostgreSQL. */
const POSTGRES_IMAGE = "postgres:17-alpine";

export const TEST_DATABASE_STARTUP_TIMEOUT_MS = 180_000;

export type TestDatabase = {
  connection: DatabaseConnection;
  /** Empties every application table (reference tables are kept), so that each test starts from a blank database. */
  clearAllTables: () => Promise<void>;
  stop: () => Promise<void>;
};

/**
 * Starts a throwaway PostgreSQL container (Docker must be running) and applies every migration.
 * One deployment serves one person: tests isolate themselves by clearing the tables, not by user.
 */
export async function startTestDatabase(): Promise<TestDatabase> {
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
  const connection = connectToDatabase(container.getConnectionUri());
  await migrateDatabase(connection);

  return {
    connection,
    clearAllTables: async () => {
      const keptTableNamesLiteral = REFERENCE_TABLE_NAMES.map((tableName) => `'${tableName}'`).join(", ");
      await connection.db.execute(`
        DO $$
        DECLARE table_names text;
        BEGIN
          SELECT string_agg(format('%I', tablename), ', ') INTO table_names
          FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN (${keptTableNamesLiteral});
          IF table_names IS NOT NULL THEN
            EXECUTE 'TRUNCATE ' || table_names || ' CASCADE';
          END IF;
        END $$;
      `);
    },
    stop: async () => {
      await connection.close();
      await container.stop();
    },
  };
}
