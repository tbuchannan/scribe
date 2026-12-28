import "server-only";
import postgres from "postgres";
import { databaseUrl } from "@/server/config";
import { createStore } from "@/server/content/store";
import { createApplicationStore } from "@/server/applications/store";

const globalDb = globalThis as unknown as {
  scribeClient?: ReturnType<typeof postgres>;
};
export function getStore() {
  globalDb.scribeClient ??= postgres(databaseUrl(), {
    max: 5,
    connect_timeout: 3,
    idle_timeout: 20,
    onnotice: () => {},
  });
  return createStore(globalDb.scribeClient);
}
export function getApplicationStore() {
  getStore();
  return createApplicationStore(globalDb.scribeClient!);
}
export function getDatabaseClient() {
  getStore();
  return globalDb.scribeClient!;
}
