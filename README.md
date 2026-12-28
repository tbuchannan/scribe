# Scribe

A private, local career workspace. P1 implements structured master résumé editing, career knowledge CRUD, fact verification, explicit AI-sharing permissions, immutable source versions and optimistic concurrency. P2 adds applications, independently autosaved résumé/question drafts, standalone preparation, manual approvals and immutable submission history. P3 adds a metered OpenAI gateway, durable budget reservations, exact-text embedding reuse and Settings/usage. Tailoring, answer generation workflows, templates/PDF and backup/restore remain later phases.

## Run locally

Requires Node 24, npm 12, and Docker Desktop with Compose. Dependencies are pinned in `package-lock.json`.

1. Run `npm ci`.
2. Copy `.env.example` to `.env` and choose a local database password. Update both URLs if you change it.
3. Run `docker compose up -d`.
4. Run `npm run db:migrate` and `npm run db:check`.
5. Run `npm run dev` and open <http://127.0.0.1:3000>.

Next.js runs on the host; the database publishes only to loopback. No AI keys are needed for manual work or tests. `npm run build` then `npm start` runs a production build locally. Stop the database with `docker compose stop`; do not use `down -v` unless you intend to permanently delete its data.

This implementation session used an isolated native PostgreSQL 15 instance on port 54339 because Docker was unavailable. Its connection settings and data are ignored local files. The application and relational tests were verified against PostgreSQL; the Compose/pgvector runtime still needs verification on a Docker-enabled machine. `db:check` explicitly fails if vector support is unavailable rather than reporting success.

## Use the workspace

Master Résumé supports contact details and ordered experience, skills, education, project and custom sections. Sections, items and bullets retain stable IDs when moved. P2 autosaves after 600ms of inactivity; explicit Save is also available. Server conflicts preserve your typed input and offer an explicit reload of the saved version. Failed saves stop automatic retries until you deliberately retry; unresolved drafts warn before navigation.

Applications require company, position and a pasted job description. Normalized duplicate matches offer reopening or creating a distinct record. Each application starts with an independent copy of the saved master. Metadata, résumé and each question have separate revision guards and save states. Draft → Submitted/Archived and Submitted → Draft/Archived are supported; Archived must reopen as Draft. Marking Submitted flushes workspace drafts before recording immutable preparation history. External submission remains manual. Reopening does not change prior history.

Standalone questions need no application or job description. Questions and answer drafts save independently. Manual approval preserves the exact question/constraints/answer version, checks optional word/character/sentence limits, and adds it to the local Answer Bank; later edits preserve earlier approvals. Text search/copy remains local and free. Optional limits use whitespace-separated words, Unicode code points and nonempty sentence segments separated by `.?!`. Generation workflows arrive in P4/P5.

## Optional AI and usage

Open **Settings & usage** to set the monthly budget (default $10, UTC) and inspect request metadata, known usage and unresolved reservations. To make live requests, set `OPENAI_API_KEY` and `AI_ENABLED=true` in local `.env`, restart the app, and enable saved AI preferences. API billing is separate from ChatGPT. Never expose the key through `NEXT_PUBLIC_` variables. Routine tests force live AI off and use fake adapters; no live provider call was made during P3 development.

Generation is configured for OpenAI GPT-6 Luna, and embeddings for text-embedding-3-small / 1536 dimensions. The versioned rate card was checked on December 28, 2026; model access is account-dependent. Estimates reserve conservative input/cache-write pricing, bounded output and upward-rounded USD micro-units. Unpriced models are blocked. Changes to provider pricing require a reviewed rate-card update. See [AI/search contract](docs/adr/0006-metered-ai-and-search.md).

For a verified/shareable career source or approved answer, choose **Prepare search embedding**, inspect the exact text and explicitly allow external sharing. An unchanged compatible embedding is reused for free. Saves, imports and approvals never trigger paid requests. Career payloads omit contact, date, organization and URL fields; inspect free text for confidential details before sharing. Hiding an approved answer removes it from text/vector retrieval while preserving historical records.

Unknown completion, timeout, post-dispatch cancellation or crash retains the maximum reservation. Operations never retry automatically; an explicit retry uses a new operation ID and another reservation. Refresh usage to classify interrupted attempts after two minutes. Check completed provider billing before reconciling an uncertain charge, including when the verified cost is zero. Lowering the budget does not erase spend/holds; outstanding holds carry across UTC month boundaries. Known cost is booked to the admission month. A cost exceeding its bound disables new paid requests. Manual editing, reads, copying and local search remain usable.

Exact cosine retrieval requires pgvector (`npm run db:check`). This host's native PostgreSQL lacks the extension, so the implemented pgvector ranking path still requires verification on the Compose runtime. Semantic answer results also remain disabled pending review and metered evaluation of [relevance fixtures](tests/fixtures/retrieval-evaluation.json); no arbitrary cutoff or retrieval-quality claim is made. These are outstanding P3/P5 gates.

Career Knowledge stores roles, projects, skills and accomplishments. Sources begin **Unverified / Local only**. Review the full facts, verify the exact saved revision, then separately allow AI sharing. Editing factual content creates an immutable version and resets both permissions. Deletion removes active eligibility while preserving history; roles/projects with active accomplishments must have those accomplishments reassigned or removed first. Local-only facts remain fully editable.

## Stage résumé candidates

`npm run data:stage -- path/to/resume.pdf` extracts text locally into ignored `.local/candidate-resume.txt`. Review the text against the PDF; extraction is not verification. Do not commit personal documents or candidate files.

`npm run data:stage -- .local/resume-candidates.json` imports a reviewed candidate structure: `documentId`, optional `master`, and `sources` entries with a stable `key`, optional `parentKey`, and `content` matching the career schema. It never verifies facts or permits external sharing. Repeating a document/key skips existing candidates, including deleted ones; use a new document ID for a distinct import. The master is staged only while it is untouched and blank. Invalid batches roll back atomically. See [schema](src/features/content/schema.ts) and [import test](tests/integration/persistence.test.ts) for a synthetic example.

The owner-provided résumé has been staged only in local data during development. Its facts require owner review. Experience mentioned in project notes but absent from that document was not invented.

## Code style

Run `npm run check` to check ESLint and Prettier across the repository. Lint warnings fail the check. Use `npm run lint:fix` to apply safe lint fixes and `npm run format` to format source code, tests, configuration and documentation.

`npm ci` installs the Husky pre-commit hook through the `prepare` script. Before each commit, lint-staged fixes and lints staged JavaScript/TypeScript files and formats supported staged files with Prettier. Remaining lint errors block the commit. Generated files, dependency metadata and private local data are excluded from formatting.

VS Code recommends the ESLint and Prettier extensions and enables formatting and lint fixes on save. Other editors can use `.editorconfig` and `.prettierrc.json`. GitHub Actions runs `npm run check` on every push and pull request, including changes made without the local hooks.

## Verify

Create a separate database whose name ends in `_test` and set `TEST_DATABASE_URL`. For Compose:

`docker compose exec db createdb -U scribe scribe_test`

Integration tests apply migrations automatically. **Tests truncate that test database.** They reject non-loopback targets and database names without the `_test` suffix; never put your primary data there. Browser tests use that same dedicated test database and port 3100, so run integration/browser suites sequentially.

- `npm run typecheck`
- `npm run check` — ESLint and Prettier
- `npm test` — unit and real-PostgreSQL integration tests
- `npx playwright install chromium` — one-time browser setup
- `npm run test:e2e` — browser workflows, desktop/mobile screenshots
- `npm run build`

Migrations are tracked by Drizzle and are safe to rerun. `npm run db:generate` generates schema changes; review the SQL before applying it. The initial migration also includes explicit deferred ownership constraints and immutability triggers; preserve these in future migrations. Tests verify snapshot immutability, source deletion/verification rules, concurrent writes, import idempotency and rollback. No test calls an AI provider.

## Project references

[Specification](PROJECT-SPEC.md) · [Glossary](GLOSSARY.md) · [Agreed decisions](PROJECT-NOTES.md) · [ADRs](docs/adr/) · [Implementation roadmap](docs/superpowers/plans/2026-12-27-scribe-implementation-plan.md)

The second specification file is currently identical to `PROJECT-SPEC.md`; use the latter as the working reference. Existing historical documents have been preserved.
