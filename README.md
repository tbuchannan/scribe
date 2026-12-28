# Scribe

A private, local career workspace. P1 implements structured master résumé editing, career knowledge CRUD, fact verification, explicit AI-sharing permissions, immutable source versions and optimistic concurrency. P2 adds applications, independently autosaved résumé/question drafts, standalone preparation, manual approvals and immutable submission history. AI requests, semantic search, templates/PDF and backup/restore remain later phases.

## Run locally

Requires Node 24, npm 12, and Docker Desktop with Compose. Dependencies are pinned in `package-lock.json`.

1. Run `npm ci`.
2. Copy `.env.example` to `.env` and choose a local database password. Update both URLs if you change it.
3. Run `docker compose up -d`.
4. Run `npm run db:migrate` and `npm run db:check`.
5. Run `npm run dev` and open <http://127.0.0.1:3000>.

Next.js runs on the host; the database publishes only to loopback. No AI keys are needed and P1 makes no paid calls. `npm run build` then `npm start` runs a production build locally. Stop the database with `docker compose stop`; do not use `down -v` unless you intend to permanently delete its data.

This implementation session used an isolated native PostgreSQL 15 instance on port 54339 because Docker was unavailable. Its connection settings and data are ignored local files. The application and relational tests were verified against PostgreSQL; the Compose/pgvector runtime still needs verification on a Docker-enabled machine. `db:check` explicitly fails if vector support is unavailable rather than reporting success.

## Use the workspace

Master Résumé supports contact details and ordered experience, skills, education, project and custom sections. Sections, items and bullets retain stable IDs when moved. P2 autosaves after 600ms of inactivity; explicit Save is also available. Server conflicts preserve your typed input and offer an explicit reload of the saved version. Failed saves stop automatic retries until you deliberately retry; unresolved drafts warn before navigation.

Applications require company, position and a pasted job description. Normalized duplicate matches offer reopening or creating a distinct record. Each application starts with an independent copy of the saved master. Metadata, résumé and each question have separate revision guards and save states. Draft → Submitted/Archived and Submitted → Draft/Archived are supported; Archived must reopen as Draft. Marking Submitted flushes workspace drafts before recording immutable preparation history. External submission remains manual. Reopening does not change prior history.

Standalone questions need no application or job description. Questions and answer drafts save independently. Manual approval preserves the exact question/constraints/answer version, checks optional word/character/sentence limits, and adds it to the local Answer Bank; later edits preserve earlier approvals. Search/copy remains local and free. Optional limits use whitespace-separated words, Unicode code points and nonempty sentence segments separated by `.?!`. No similarity retrieval or AI generation is connected yet.

Career Knowledge stores roles, projects, skills and accomplishments. Sources begin **Unverified / Local only**. Review the full facts, verify the exact saved revision, then separately allow AI sharing. Editing factual content creates an immutable version and resets both permissions. Deletion removes active eligibility while preserving history; roles/projects with active accomplishments must have those accomplishments reassigned or removed first. Local-only facts remain fully editable.

## Stage résumé candidates

`npm run data:stage -- path/to/resume.pdf` extracts text locally into ignored `.local/candidate-resume.txt`. Review the text against the PDF; extraction is not verification. Do not commit personal documents or candidate files.

`npm run data:stage -- .local/resume-candidates.json` imports a reviewed candidate structure: `documentId`, optional `master`, and `sources` entries with a stable `key`, optional `parentKey`, and `content` matching the career schema. It never verifies facts or permits external sharing. Repeating a document/key skips existing candidates, including deleted ones; use a new document ID for a distinct import. The master is staged only while it is untouched and blank. Invalid batches roll back atomically. See [schema](src/features/content/schema.ts) and [import test](tests/integration/persistence.test.ts) for a synthetic example.

The owner-provided résumé has been staged only in local data during development. Its facts require owner review. Experience mentioned in project notes but absent from that document was not invented.

## Verify

Create a separate database whose name ends in `_test` and set `TEST_DATABASE_URL`. For Compose:

`docker compose exec db createdb -U scribe scribe_test`

Integration tests apply migrations automatically. **Tests truncate that test database.** They reject non-loopback targets and database names without the `_test` suffix; never put your primary data there. Browser tests use that same dedicated test database and port 3100, so run integration/browser suites sequentially.

- `npm run typecheck`
- `npm run lint`
- `npm test` — unit and real-PostgreSQL integration tests
- `npx playwright install chromium` — one-time browser setup
- `npm run test:e2e` — browser workflows, desktop/mobile screenshots
- `npm run build`

Migrations are tracked by Drizzle and are safe to rerun. `npm run db:generate` generates schema changes; review the SQL before applying it. The initial migration also includes explicit deferred ownership constraints and immutability triggers; preserve these in future migrations. Tests verify snapshot immutability, source deletion/verification rules, concurrent writes, import idempotency and rollback. No test calls an AI provider.

## Project references

[Specification](PROJECT-SPEC.md) · [Glossary](GLOSSARY.md) · [Agreed decisions](PROJECT-NOTES.md) · [ADRs](docs/adr/) · [Implementation roadmap](docs/superpowers/plans/2026-12-27-scribe-implementation-plan.md)

The second specification file is currently identical to `PROJECT-SPEC.md`; use the latter as the working reference. Existing historical documents have been preserved.
