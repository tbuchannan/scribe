import { test, expect } from "@playwright/test";
import postgres from "postgres";
import { assertTestDatabase } from "../../src/server/config";

test.beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL ?? "";
  assertTestDatabase(url);
  const sql = postgres(url);
  try {
    await sql`TRUNCATE applications, application_questions, approved_answers, application_submissions CASCADE`;
  } finally {
    await sql.end();
  }
});

test("creates applications, warns on duplicates and preserves autosaved preparation", async ({
  page,
}) => {
  await page.goto("/applications");
  await page.getByRole("button", { name: "New application" }).click();
  await page.getByLabel("Company", { exact: true }).fill("P2 Example");
  await page.getByLabel("Position", { exact: true }).fill("Engineer");
  await page
    .getByLabel("Job description", { exact: true })
    .fill("Build reliable software.");
  await page
    .getByRole("button", { name: "Create application", exact: true })
    .click();
  await expect(page).toHaveURL(/\/applications\/[a-f0-9-]+$/);
  const workspaceUrl = page.url();
  await page.getByRole("button", { name: "Add question" }).click();
  const question = page
    .getByRole("article", { name: "Question draft" })
    .first();
  await question
    .getByLabel("Question", { exact: true })
    .fill("Why this company?");
  await question.getByLabel("Draft answer").fill("I value reliable systems.");
  await expect(question.getByRole("status").first()).toHaveText("Saved");
  await page.reload();
  await expect(page.getByLabel("Draft answer")).toHaveValue(
    "I value reliable systems.",
  );
  await page
    .getByRole("article", { name: "Question draft" })
    .getByRole("button", { name: "Approve answer", exact: true })
    .click();
  await expect(
    page.getByText("Approved version saved.", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Mark Submitted", exact: true })
    .click();
  await expect(
    page.getByText("Submitted", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Submission history" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reopen as Draft" }).click();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Applications", exact: true })
    .click();
  await page.getByRole("button", { name: "New application" }).click();
  await page.getByLabel("Company", { exact: true }).fill("p2 example");
  await page.getByLabel("Position", { exact: true }).fill("Engineer");
  await page
    .getByLabel("Job description", { exact: true })
    .fill("Build reliable software.");
  await page
    .getByRole("button", { name: "Create application", exact: true })
    .click();
  await expect(
    page.getByText("A similar application already exists."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Reopen existing application" }),
  ).toHaveAttribute("href", new URL(workspaceUrl).pathname);
  await page
    .getByRole("button", { name: "Create distinct application" })
    .click();
  await expect(page).toHaveURL(/\/applications\/[a-f0-9-]+$/);
  expect(page.url()).not.toBe(workspaceUrl);
});

test("standalone questions save independently and approved versions remain in the bank", async ({
  page,
}) => {
  await page.goto("/questions");
  await page.getByRole("button", { name: "Add question" }).click();
  const first = page.getByRole("article", { name: "Question draft" }).first();
  await first
    .getByLabel("Question", { exact: true })
    .fill("Describe a meaningful project.");
  await first.getByLabel("Draft answer").fill("I added deployment checks.");
  await expect(first.getByRole("status").first()).toHaveText("Saved");
  await first
    .getByRole("button", { name: "Approve answer", exact: true })
    .click();
  await expect(
    first.getByText("Approved version saved.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add question" }).click();
  const second = page.getByRole("article", { name: "Question draft" }).nth(1);
  await second
    .getByLabel("Question", { exact: true })
    .fill("Another question?");
  await second.getByLabel("Draft answer").fill("Independent draft.");
  await expect(second.getByRole("status").first()).toHaveText("Saved");
  await first.getByLabel("Draft answer").fill("Edited current draft.");
  await expect(first.getByRole("status").first()).toHaveText("Saved");
  await page.goto("/answers");
  await page.getByLabel("Search approved answers").fill("deployment checks");
  await expect(
    page.getByText("I added deployment checks.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Edited current draft.", { exact: true }),
  ).toHaveCount(0);
});

test("typing during an in-flight question save is preserved and saved next", async ({
  page,
}) => {
  await page.goto("/questions");
  await expect(
    page.getByRole("button", { name: "Add question" }),
  ).toBeEnabled();
  const previousCount = await page
    .getByRole("article", { name: "Question draft" })
    .count();
  await page.getByRole("button", { name: "Add question" }).click();
  await expect(
    page.getByRole("article", { name: "Question draft" }),
  ).toHaveCount(previousCount + 1);
  const question = page.getByRole("article", { name: "Question draft" }).last();
  let blocked = false;
  await page.route("**/api/questions/*", async (route) => {
    if (route.request().method() === "PUT" && !blocked) {
      blocked = true;
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.fulfill({ response });
    } else await route.continue();
  });
  await question.getByLabel("Question", { exact: true }).fill("First input");
  await expect(question.getByRole("status").first()).toHaveText("Saving…");
  await question.getByLabel("Question", { exact: true }).fill("Latest input");
  await expect(question.getByRole("status").first()).toHaveText("Saved");
  await expect(question.getByLabel("Question", { exact: true })).toHaveValue(
    "Latest input",
  );
  await page.reload();
  await expect(
    page
      .getByRole("article", { name: "Question draft" })
      .last()
      .getByLabel("Question", { exact: true }),
  ).toHaveValue("Latest input");
});

test("reconnecting never replaces a failed draft with an older saved version", async ({
  page,
  context,
}) => {
  await page.goto("/questions");
  await expect(
    page.getByRole("button", { name: "Add question" }),
  ).toBeEnabled();
  const previousCount = await page
    .getByRole("article", { name: "Question draft" })
    .count();
  await page.getByRole("button", { name: "Add question" }).click();
  await expect(
    page.getByRole("article", { name: "Question draft" }),
  ).toHaveCount(previousCount + 1);
  const question = page.getByRole("article", { name: "Question draft" }).last();
  await question.getByLabel("Question", { exact: true }).fill("Saved version");
  await expect(question.getByRole("status").first()).toHaveText("Saved");
  await context.setOffline(true);
  await question
    .getByLabel("Question", { exact: true })
    .fill("Unsaved offline version");
  await expect(question.getByRole("alert")).toBeVisible();
  const reconnected = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      response.url().endsWith("/api/questions"),
  );
  await context.setOffline(false);
  await reconnected;
  await expect(question.getByLabel("Question", { exact: true })).toHaveValue(
    "Unsaved offline version",
  );
  await question
    .getByRole("button", { name: "Retry save", exact: true })
    .click();
  await expect(question.getByRole("status").first()).toHaveText("Saved");
});

test("marking Submitted flushes the latest résumé and question drafts before recording history", async ({
  page,
}) => {
  const created = await page.request.post("/api/applications", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: {
      content: {
        company: "Flush Example",
        position: "Engineer",
        jobDescription: "Build systems.",
      },
      allowDuplicate: true,
    },
  });
  const application = (await created.json()).data.application;
  await page.goto(`/applications/${application.id}`);
  await page
    .getByText("Application résumé draft · separate from master", {
      exact: true,
    })
    .click();
  await page.getByLabel("Full name").fill("Latest application name");
  await page.getByRole("button", { name: "Add question" }).click();
  const question = page.getByRole("article", { name: "Question draft" });
  await question
    .getByLabel("Question", { exact: true })
    .fill("Submission-time question");
  await page
    .getByRole("button", { name: "Mark Submitted", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Submission history" }),
  ).toBeVisible();
  const history = (
    await (
      await page.request.get(`/api/applications/${application.id}/submissions`)
    ).json()
  ).data;
  expect(history[0].content.resume.name).toBe("Latest application name");
  expect(history[0].content.questions[0].text).toBe("Submission-time question");
});
