import { config } from "dotenv";
import postgres from "postgres";
import { databaseUrl } from "../src/server/config";

config({ path: ".env", quiet: true });
const client = postgres(databaseUrl(), { max: 1, connect_timeout: 3 });
try {
  await client`SELECT 1`;
  const available =
    await client`SELECT name FROM pg_available_extensions WHERE name = 'vector'`;
  if (!available.length)
    throw new Error(
      "PostgreSQL is reachable, but pgvector is unavailable. Use the project's Compose image for vector workflows.",
    );
  await client`CREATE EXTENSION IF NOT EXISTS vector`;
  const [extension] =
    await client`SELECT extversion FROM pg_extension WHERE extname = 'vector'`;
  console.log(`PostgreSQL ready; pgvector ${extension.extversion} enabled.`);
} catch (error) {
  console.error(
    error instanceof Error &&
      error.message.startsWith("PostgreSQL is reachable")
      ? error.message
      : "Database check failed. Check your local PostgreSQL configuration.",
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
