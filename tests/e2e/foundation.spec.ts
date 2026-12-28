import { test, expect } from "@playwright/test";
import postgres from "postgres";
import { assertTestDatabase } from "../../src/server/config";

test.beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL ?? "";
  assertTestDatabase(url);
  const sql = postgres(url);
  try {
    await sql`TRUNCATE content_snapshots, source_versions, career_sources, master_resumes CASCADE`;
  } finally {
    await sql.end();
  }
});

test("career sources remain private until verification and deliberate sharing", async ({
  page,
}) => {
  await page.goto("/career");
  await page.getByRole("button", { name: "Add career source" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Deployment checks");
  await page
    .getByLabel("Personal contribution")
    .fill("Added automated checks.");
  await page.getByRole("button", { name: "Save source", exact: true }).click();
  await expect(page.getByText("Unverified", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Review and verify" }).click();
  await expect(page.getByText("Verified", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Allow AI sharing" }).click();
  await expect(
    page.getByText("AI sharing allowed", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Deployment checks" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit source" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Deployment validation");
  await page.getByRole("button", { name: "Save source", exact: true }).click();
  await expect(page.getByText("Unverified", { exact: true })).toBeVisible();
  await expect(page.getByText("Local only", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete source" }).click();
  await page.getByRole("button", { name: "Confirm deletion" }).click();
  await expect(
    page.getByRole("heading", { name: "Deployment validation" }),
  ).toHaveCount(0);
});

test("master résumé saves structured Unicode content and keeps stable IDs on reorder", async ({
  page,
}) => {
  await page.goto("/master-resume");
  await page.getByLabel("Full name").fill("Renée Example");
  await page.getByLabel("Email", { exact: true }).fill("renee@example.com");
  await page.getByRole("button", { name: "Add section" }).click();
  await page.getByLabel("Section title").fill("Experience");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("Item title").fill("Software Engineer");
  await page.getByRole("button", { name: "Add bullet" }).click();
  await page.getByLabel("Bullet text").fill("Built reliable systems.");
  await page.getByRole("button", { name: "Save master résumé" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  const before = (await (await page.request.get("/api/master-resume")).json())
    .data.content;
  const originalItemId = before.sections[0].items[0].id;
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page
    .getByLabel("Item title", { exact: true })
    .nth(1)
    .fill("Another experience");
  await page
    .getByRole("button", { name: "Move item up", exact: true })
    .nth(1)
    .click();
  await page.getByRole("button", { name: "Save master résumé" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.reload();
  await expect(page.getByLabel("Full name")).toHaveValue("Renée Example");
  await expect(page.getByLabel("Bullet text")).toHaveValue(
    "Built reliable systems.",
  );
  await expect(
    page.getByLabel("Item title", { exact: true }).first(),
  ).toHaveValue("Another experience");
  const after = (await (await page.request.get("/api/master-resume")).json())
    .data.content;
  expect(after.sections[0].items[1].id).toBe(originalItemId);
  expect(after.sections[0].id).toBe(before.sections[0].id);
});

test("stale tab save preserves input and offers a deliberate reload", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const first = await context.newPage();
  const second = await context.newPage();
  await first.goto("/master-resume");
  await second.goto("/master-resume");
  await expect(first.getByLabel("Full name")).toBeVisible();
  await expect(second.getByLabel("Full name")).toBeVisible();
  await first.getByLabel("Full name").fill("Newest server content");
  await first.getByRole("button", { name: "Save master résumé" }).click();
  await expect(first.getByRole("status")).toContainText("Saved");
  await second.getByLabel("Full name").fill("Unsaved local content");
  await second.getByRole("button", { name: "Save master résumé" }).click();
  await expect(second.getByRole("main").getByRole("alert")).toContainText(
    "changed",
  );
  await expect(second.getByLabel("Full name")).toHaveValue(
    "Unsaved local content",
  );
  await second
    .getByRole("button", { name: "Load latest saved version" })
    .click();
  await expect(second.getByLabel("Full name")).toHaveValue(
    "Newest server content",
  );
  await context.close();
});

test("hostile JSON and foreign origins cannot change records", async ({
  request,
}) => {
  const foreign = await request.post("/api/career", {
    headers: { Origin: "https://untrusted.example" },
    data: { kind: "skill", title: "Injected" },
  });
  expect(foreign.status()).toBe(403);
  const invalid = await request.post("/api/career", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: { kind: "skill", title: "Forged", verified: true },
  });
  expect(invalid.status()).toBe(400);
  const sources = await request.get("/api/career");
  expect(
    (await sources.json()).data.some(
      (s: { content: { title: string } }) =>
        s.content.title === "Injected" || s.content.title === "Forged",
    ),
  ).toBe(false);
});

test("failed save keeps typed content available for retry", async ({
  page,
}) => {
  await page.goto("/master-resume");
  await page.getByLabel("Full name").fill("Keep this draft");
  await page.route("**/api/master-resume", async (route) => {
    if (route.request().method() === "PUT")
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Database unavailable. Your input has not been saved.",
          code: "unavailable",
        }),
      });
    else await route.continue();
  });
  await page.getByRole("button", { name: "Save master résumé" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "unavailable",
  );
  await expect(page.getByLabel("Full name")).toHaveValue("Keep this draft");
});

test("overview is usable on desktop and mobile", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Your next chapter",
  );
  await page.screenshot({
    path: "test-results/p1-overview-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/p1-overview-mobile.png",
    fullPage: true,
  });
});

for (const editor of [
  { link: "Master résumé", path: "/master-resume", field: "Full name" },
  { link: "Career knowledge", path: "/career", field: "Title" },
]) {
  test(`browser Back protects unsaved ${editor.link} input`, async ({
    page,
  }) => {
    await page.goto("/");
    await page
      .getByRole("navigation")
      .getByRole("link", { name: editor.link, exact: true })
      .click();
    if (editor.path === "/career")
      await page.getByRole("button", { name: "Add career source" }).click();
    await page
      .getByLabel(editor.field, { exact: true })
      .fill("Unsaved history draft");
    await expect(page.getByRole("status")).toContainText("Unsaved changes");
    const dialog = page.waitForEvent("dialog", { timeout: 5000 });
    await page.evaluate(() => history.back());
    await (await dialog).dismiss();
    await expect(page).toHaveURL(new RegExp(`${editor.path}$`));
    await expect(page.getByLabel(editor.field, { exact: true })).toHaveValue(
      "Unsaved history draft",
    );
    const leave = page.waitForEvent("dialog", { timeout: 5000 });
    await page.evaluate(() => history.back());
    await (await leave).accept();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Your next chapter",
    );
  });
}
