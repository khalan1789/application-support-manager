import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import * as schema from "./schema.ts";

export type DatabaseClient = PostgresJsDatabase<typeof schema>;

export type DatabaseConnection = {
  db: DatabaseClient;
  close: () => Promise<void>;
};

const MIGRATIONS_DIRECTORY_PATH = fileURLToPath(new URL("../migrations", import.meta.url));

export function connectToDatabase(connectionUri: string): DatabaseConnection {
  const sqlClient = postgres(connectionUri);
  return {
    db: drizzle(sqlClient, { schema }),
    close: () => sqlClient.end(),
  };
}

export async function migrateDatabase(connection: DatabaseConnection): Promise<void> {
  await migrate(connection.db, { migrationsFolder: MIGRATIONS_DIRECTORY_PATH });
}
