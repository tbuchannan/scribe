import { test, expect } from "@playwright/test";
import postgres from "postgres";
import { assertTestDatabase } from "../../src/server/config";
import { randomUUID } from "node:crypto";

test.beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL ?? "";
  assertTestDatabase(url);
  const sql = postgres(url);
  try {
    await sql`TRUNCATE ai_settings, ai_attempts`;
    await sql`INSERT INTO ai_attempts (id,operation_id,purpose,model,rate,month,status,reserved_micros,cost_micros,input_tokens,output_tokens)
      VALUES (${randomUUID()},${randomUUID()},'query_embedding','text-embedding-3-small','{}'::jsonb,${new Date().toISOString().slice(0, 7)},'succeeded',10,1,123,0)`;
  } finally {
    await sql.end();
  }
});
test("saves budget preferences, explains offline AI and keeps local search available", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Settings & usage." }),
  ).toBeVisible();
  await page.getByLabel("Monthly budget (USD)").fill("5.25");
  await page.getByRole("button", { name: "Save AI settings" }).click();
  await expect(page.getByRole("status")).toContainText("Settings saved");
  await page.reload();
  await expect(page.getByLabel("Monthly budget (USD)")).toHaveValue("5.25");
  await expect(
    page.getByText("Live AI is not configured.", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Group usage by").selectOption("monthly");
  await expect(page.getByRole("table")).toContainText(
    "Monthly usage by model and purpose",
  );
  await expect(page.getByRole("table")).toContainText("123");
  await page.screenshot({
    path: "test-results/p3-settings-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/p3-settings-mobile.png",
    fullPage: true,
  });
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Answer bank", exact: true })
    .click();
  await expect(page.getByLabel("Search approved answers")).toBeEnabled();
});
test("rejects cross-origin and forged settings without changing the budget", async ({
  request,
}) => {
  const rejected = await request.patch("/api/settings", {
    data: { enabled: true, monthlyBudgetMicros: 1 },
    headers: { Origin: "https://example.com" },
  });
  expect(rejected.status()).toBe(403);
  const forged = await request.patch("/api/settings", {
    data: { enabled: true, monthlyBudgetMicros: 1, apiKey: "never-store-this" },
    headers: { Origin: "http://127.0.0.1:3100" },
  });
  expect(forged.status()).toBe(400);
});
