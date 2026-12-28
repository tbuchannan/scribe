export function databaseUrl(): string {
  const value = process.env.DATABASE_URL;
  if (!value)
    throw new Error(
      "DATABASE_URL is missing. Copy .env.example to .env and configure the local database.",
    );
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      "The local database URL is invalid. Check DATABASE_URL without sharing its credentials.",
    );
  }
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
  ) {
    throw new Error(
      "Use a PostgreSQL database on loopback for this local application.",
    );
  }
  return value;
}
export function assertTestDatabase(value: string): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      "Set TEST_DATABASE_URL to a separate local database ending in _test.",
    );
  }
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    !/^\/[a-zA-Z0-9_]+_test$/.test(url.pathname)
  ) {
    throw new Error(
      "Test database must be local and its name must end in _test. Primary data will not be touched.",
    );
  }
}
