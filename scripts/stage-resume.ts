import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { config } from "dotenv";
import postgres from "postgres";
import { PDFParse } from "pdf-parse";
import { databaseUrl } from "../src/server/config";
import { createStore } from "../src/server/content/store";

config({ path: ".env", quiet: true });
const file = process.argv[2];
if (!file) {
  console.error(
    "Usage: npm run data:stage -- <local.pdf | candidates.json>. PDF text is extracted locally; JSON facts are staged unverified/private.",
  );
  process.exitCode = 1;
} else if (file.toLowerCase().endsWith(".pdf")) {
  const parser = new PDFParse({
    data: new Uint8Array(await readFile(resolve(file))),
  });
  try {
    const text = await parser.getText();
    await mkdir(".local", { recursive: true });
    await writeFile(".local/candidate-resume.txt", text.text, "utf8");
    console.log(
      "Extracted text to .local/candidate-resume.txt for local review. No career facts were verified or sent externally.",
    );
  } finally {
    await parser.destroy();
  }
} else {
  const client = postgres(databaseUrl(), { max: 1, connect_timeout: 3 });
  try {
    const result = await createStore(client).stageCandidates(
      JSON.parse(await readFile(resolve(file), "utf8")),
    );
    console.log(
      `Staged ${result.created} unverified/local-only sources; skipped ${result.skipped} existing candidates. Master ${result.masterStaged ? "staged for review" : "left unchanged"}.`,
    );
  } catch {
    console.error(
      "Staging failed. Check candidate structure and the local database. Existing content was not overwritten.",
    );
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
