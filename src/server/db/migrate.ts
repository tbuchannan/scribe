import type { Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import path from "node:path";

export async function migrateDatabase(client: Sql) {
  await migrate(drizzle(client), {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
}
