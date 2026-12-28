import { config } from "dotenv";
import postgres from "postgres";
import { databaseUrl } from "../src/server/config";
import { migrateDatabase } from "../src/server/db/migrate";

config({ path: ".env", quiet: true });
const client = postgres(databaseUrl(), {
  max: 1,
  connect_timeout: 3,
  onnotice: () => {},
});
try {
  await migrateDatabase(client);
  console.log("Database migrations applied. Existing data preserved.");
} catch {
  console.error(
    "Migration failed. Check the local database connection and migration history.",
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
