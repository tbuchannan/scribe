import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";
import { assertTestDatabase } from "@/server/config";
import { migrateDatabase } from "@/server/db/migrate";
import { createApplicationStore } from "@/server/applications/store";
import { createStore } from "@/server/content/store";

config({ path: ".env", quiet: true });
const url = process.env.TEST_DATABASE_URL ?? "";
assertTestDatabase(url);
const sql = postgres(url, { max: 4, onnotice: () => {} });
const store = createApplicationStore(sql);
const input = {
  company: "Example",
  position: "Engineer",
  jobDescription: "Build reliable software.",
};
beforeAll(async () => {
  await migrateDatabase(sql);
});
beforeEach(async () => {
  await sql`TRUNCATE applications, application_questions, approved_answers, application_submissions, master_resumes CASCADE`;
});
afterAll(async () => {
  await sql.end();
});

it("warns on normalized duplicates and permits an explicit distinct application", async () => {
  const first = await store.createApplication(input);
  expect(first.application?.status).toBe("Draft");
  const duplicate = await store.createApplication({
    company: " EXAMPLE ",
    position: "engineer",
    jobDescription: "Build   reliable software.",
  });
  expect(duplicate.application).toBeNull();
  expect(duplicate.duplicates[0].id).toBe(first.application!.id);
  const distinct = await store.createApplication(input, true);
  expect(distinct.application?.id).not.toBe(first.application!.id);
  expect(await store.listApplications("", "Draft")).toHaveLength(2);
});
it("copies the master, preserves draft independence and rejects stale writes", async () => {
  const masterStore = createStore(sql);
  const master = await masterStore.getMaster();
  await masterStore.saveMaster(master.revision, {
    ...master.content,
    name: "Original master",
  });
  const application = (await store.createApplication(input)).application!;
  expect(application.resumeDraft.name).toBe("Original master");
  await masterStore.saveMaster(2, {
    ...master.content,
    name: "Changed master",
  });
  await store.saveResume(application.id, 1, {
    ...application.resumeDraft,
    name: "Application draft",
  });
  await expect(
    store.saveResume(application.id, 1, application.resumeDraft),
  ).rejects.toMatchObject({ code: "conflict" });
  await store.updateApplication(application.id, 1, {
    ...input,
    company: "Other company",
  });
  const saved = await store.getApplication(application.id);
  expect(saved.resumeDraft.name).toBe("Application draft");
  expect(saved.company).toBe("Other company");
  expect((await masterStore.getMaster()).content.name).toBe("Changed master");
});
it("saves standalone questions and immutable manual approvals independently of current drafts", async () => {
  const question = await store.createQuestion(null);
  const saved = await store.saveQuestion(question.id, 1, {
    text: "Why this role?",
    answer: "I enjoy building reliable systems.",
    constraints: { words: 10 },
    useJobDescription: false,
  });
  const approved = await store.approveQuestion(saved.id, saved.revision);
  await store.saveQuestion(question.id, saved.revision, {
    text: "Changed question",
    answer: "Changed draft",
    constraints: {},
    useJobDescription: false,
  });
  expect((await store.listApprovedAnswers("reliable"))[0].id).toBe(approved.id);
  expect(await store.listApprovedAnswers("Changed draft")).toEqual([]);
  expect((await store.listApprovedAnswers(""))[0].questionText).toBe(
    "Why this role?",
  );
  await expect(
    sql`UPDATE approved_answers SET answer = 'changed' WHERE id = ${approved.id}`,
  ).rejects.toThrow();
});
it("maintains immutable submission history after reopening and editing", async () => {
  const application = (await store.createApplication(input)).application!;
  const question = await store.createQuestion(application.id);
  await store.saveQuestion(question.id, 1, {
    text: "Submission-time question",
    answer: "Unapproved draft",
    constraints: { words: 20 },
  });
  const submitted = await store.transitionApplication(
    application.id,
    1,
    "Submitted",
  );
  const history = await store.listSubmissions(application.id);
  expect(history).toHaveLength(1);
  expect(history[0].content.questions).toEqual([
    {
      id: question.id,
      text: "Submission-time question",
      constraints: { words: 20 },
      useJobDescription: true,
    },
  ]);
  await store.transitionApplication(
    application.id,
    submitted.revision,
    "Draft",
  );
  await store.updateApplication(application.id, 3, {
    ...input,
    company: "Changed company",
  });
  expect((await store.listSubmissions(application.id))[0].content.company).toBe(
    "Example",
  );
  await expect(
    sql`UPDATE application_submissions SET content = '{}' WHERE id = ${history[0].id}`,
  ).rejects.toThrow();
});
it("question revisions and failures are independent, and limit violations block approval", async () => {
  const application = (await store.createApplication(input)).application!;
  const first = await store.createQuestion(application.id);
  const second = await store.createQuestion(application.id);
  await store.saveQuestion(first.id, 1, {
    text: "Why?",
    answer: "Too many words",
    constraints: { words: 1 },
  });
  await store.saveQuestion(second.id, 1, {
    text: "Another?",
    answer: "Yes",
    constraints: {},
  });
  await expect(
    store.saveQuestion(first.id, 1, {
      text: "Stale",
      answer: "Stale",
      constraints: {},
    }),
  ).rejects.toMatchObject({ code: "conflict" });
  await expect(store.approveQuestion(first.id, 2)).rejects.toMatchObject({
    code: "validation",
  });
  expect((await store.getQuestion(second.id)).answer).toBe("Yes");
  await expect(
    store.createQuestion("00000000-0000-4000-8000-000000000000"),
  ).rejects.toMatchObject({ code: "not_found" });
});
it("treats search wildcards as literal input and isolates archived state transitions", async () => {
  const app = (
    await store.createApplication({ ...input, company: "100%_Company" })
  ).application!;
  expect(await store.listApplications("%_", "all")).toHaveLength(1);
  expect(await store.listApplications("%unknown", "all")).toHaveLength(0);
  const archived = await store.transitionApplication(app.id, 1, "Archived");
  await expect(
    store.transitionApplication(app.id, archived.revision, "Submitted"),
  ).rejects.toMatchObject({ code: "validation" });
});
