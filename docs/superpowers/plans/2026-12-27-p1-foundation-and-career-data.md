# P1: Local Foundation and Verified Career Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a locally runnable application with durable master résumé and career editing, explicit fact verification, privacy controls, and tested versioning primitives for later phases.

**Architecture:** Run Next.js on the host and PostgreSQL/pgvector in Docker Compose, subject to the prerequisite decision below. Keep feature schemas separate from server-only persistence and expose validated, revision-aware mutations. Persist career versions and immutable content snapshots independently of future AI services.

**Tech Stack:** The agreed TypeScript/Next.js, Tailwind/shadcn, TanStack Query, React Hook Form/Zod, Drizzle/PostgreSQL/pgvector, Vitest and Playwright stack. Exact versions and package manager must be recorded from current compatibility evidence in Task 1; this document does not claim to have verified them.

**Spec:** [PROJECT-SPEC.md](../../../PROJECT-SPEC.md), [GLOSSARY.md](../../../GLOSSARY.md), [PROJECT-NOTES.md](../../../PROJECT-NOTES.md), [ADRs](../../adr/), and the [overall roadmap](2026-12-27-scribe-implementation-plan.md).

Status: proposed execution plan, 2026-12-27. P1 has not been implemented. This document does not mark P0 complete or convert earlier recommendations into accepted decisions. Planning is authorized; the earlier instruction not to write implementation code remains in effect for this deliverable.

## Global Constraints

- “Next.js App Router monolith and TypeScript.”
- “Local PostgreSQL + pgvector in Docker Compose; Drizzle ORM for types, migrations and database access.”
- “Run backend integrations only on the server.”
- “Keep API keys in a local .env file outside source control, with a non-secret example config.”
- “Bind local access by default.”
- “No unverified seed facts should be treated as authoritative until reviewed.”
- “Historical material retains its own text even after source content changes.”
- P1 performs no embedding/generation requests. Candidate import is local and manual; AI-assisted import must wait for P3's budget gateway.
- The scope remains one user with manual external application submission. No auth framework or additional backend service is introduced.
- Tests use synthetic career data. Personal résumé content, backups and database volumes must remain outside version control.

## Review Focus

1. Two tabs edit the same record: reject the stale mutation and preserve its local input (Tasks 3–5).
2. A verified fact changes: its new version must require verification again, and historical versions must remain readable (Tasks 3–4).
3. Removing/reordering a section or career source changes references: preserve stable IDs and immutable snapshot text (Tasks 3–5).
4. Database interruption or invalid input occurs during save: write nothing partially and retain the editor's unsaved content (Tasks 3–5).
5. Imported or confidential text enters the system: default to unverified/local-only, and exclude it from external-context selection (Tasks 4 and 6).

## Entry gate and scope boundary

The roadmap makes P0 a dependency. No P0 contract files or acceptance record currently exist. Task 1 prepares the required decisions before dependent code; do not interpret “P1” as permission to silently skip those decisions.

| Gate  | Required record before proceeding            | Proposed basis, subject to explicit acceptance                                                                                                                                                                         |
| ----- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1    | Local runtime/package versions and topology  | Windows owner environment; host Next.js plus loopback-only Compose database; package manager selected once and locked.                                                                                                 |
| D2–D4 | Lifecycle and relationship/delete matrix     | Historical content is immutable; deleting current career sources removes current eligibility without deleting snapshot text. Future application/answer version identities must be designed before adding their tables. |
| D5    | Verification/provenance/shareability policy  | Every newly created/imported source starts unverified and local-only. Verification and permission to send externally are separate explicit actions. Any content change creates a new unverified version.               |
| D6    | Master résumé section and stable-ID contract | Typed contact/experience/skills/education/projects and an explicit decision for custom sections. User may edit all master content; future AI permissions are narrower.                                                 |
| D15   | Backup envelope and preservation boundary    | Versioned logical data and immutable content; secrets excluded; vectors/template assets/usage added by their owning phases, without losing restore compatibility.                                                      |
| D16   | P1 verification dataset and local UX targets | Representative synthetic data plus the owner's reviewed candidate data; agree scale/latency targets before calling performance acceptable.                                                                             |

Routine technical choices may be resolved by the implementer within the authorized implementation scope. Product choices affecting history, deletion or external sharing must be recorded for owner review; no elapsed-time assumption counts as acceptance. Independent setup research can continue while those decisions are pending.

P1 delivers master résumé editing, career CRUD and local candidate review. Application workflows, answer approval, semantic search, AI metering behavior, résumé tailoring, templates/PDF and backup/restore UI remain with P2–P7. P1 produces contracts for future history, operations/reservations and backup records; physical tables not yet exercised by a feature should be added with that feature after the contract closes. This refines the roadmap's broad “operation/reservation schema” deliverable and avoids claiming P3 budget behavior exists in P1.

## Proposed file map

Paths below are implementation targets, not files already present. Task 1 records any deliberate naming change once so later tasks use the same contract.

| Files                                                                                                                                                    | Responsibility                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `docs/contracts/p1-foundation.md`, `docs/contracts/data-lifecycle.md`, `docs/contracts/backup-envelope.md`                                               | Accepted P1 contracts, relationship/state examples, and version compatibility boundaries.             |
| `docs/adr/0005-local-runtime-and-development-workflow.md`, `docs/adr/0006-source-verification-and-content-versions.md`                                   | Consequential new runtime/privacy/versioning decisions with status/context/consequences.              |
| `package.json`, selected lockfile, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `components.json`                       | App/toolchain setup and reproducible checks, using the selected supported versions.                   |
| `.gitignore`, `.env.example`, `compose.yaml`, `drizzle.config.ts`                                                                                        | Secret/data exclusions, non-secret local configuration, loopback DB and migrations.                   |
| `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/app/providers.tsx`, `src/components/app-navigation.tsx`                            | Accessible app shell, feature navigation and client query provider.                                   |
| `src/server/config.ts`, `src/server/db/client.ts`, `src/server/db/schema.ts`, `drizzle/`                                                                 | Server-only configuration, DB connection, tables/constraints and forward migrations.                  |
| `src/features/career/schema.ts`, `src/features/resume/schema.ts`, `src/features/content/contracts.ts`                                                    | Shared validation and domain types independent of the database/provider.                              |
| `src/server/content/service.ts`, `src/server/career/service.ts`, `src/server/resume/service.ts`                                                          | Transactional versioning, career mutations, master mutations and external-context eligibility.        |
| `src/app/api/career/route.ts`, `src/app/api/career/[id]/route.ts`, `src/app/api/career/[id]/verification/route.ts`, `src/app/api/master-resume/route.ts` | Thin JSON endpoints with validation, origin checks and consistent errors.                             |
| `src/app/career/page.tsx`, `src/features/career/editor.tsx`, `src/app/master-resume/page.tsx`, `src/features/resume/editor.tsx`                          | Career and structured résumé editors, verification/shareability controls and save state.              |
| `docs/local-data/README.md`                                                                                                                              | Instructions pointing to an ignored local candidate-data directory; contains no actual personal data. |
| `vitest.config.ts`, `playwright.config.ts`, `tests/unit/`, `tests/integration/`, `tests/e2e/`, `tests/fixtures/`                                         | Domain validation, real-DB tests, browser workflows and synthetic fixtures.                           |

## P1 domain and interface contract

These proposed contracts must be accepted in Task 1 and consistently used thereafter. Identifiers are opaque UUID strings; revisions are positive integers; timestamps are stored in UTC. Content schema versions are distinct from record revisions.

- `SourceRecord`: stable `id`, `kind` (`role`, `project`, `skill`, `accomplishment`), current version reference and optional `deletedAt`. Store relationships as queryable relational records; use structured JSON only for the versioned content payload, not to hide relationships.
- `SourceVersion`: immutable `id`, `sourceId`, increasing `revision`, validated content, provenance (manual/import plus local source reference), creation time, verification state and external-sharing permission. The contract must specify how separate verification/shareability metadata is updated without rewriting immutable factual content.
- `MasterResume`: singleton stable identity, revision, content schema version, contact data and ordered typed sections/items with stable IDs. Referenced career sources are optional provenance; the master owns its actual text.
- `ContentSnapshot`: immutable identity, content schema version, independent JSON content and copied evidence/version references. It does not resolve live source text when read. Its internal service is tested in P1; user finalization is P4.
- `MutationResult<T>`: success with saved entity/revision; validation error with field issues; conflict with current server revision; not found; or unavailable. No internal SQL, credentials or raw submitted content appears in error messages.
- `createCareerSource(input: CreateCareerSourceInput): Promise<SourceRecordView>` creates an unverified/local-only source and initial version atomically.
- `updateCareerSource(id: string, expectedRevision: number, input: CareerSourceContent): Promise<MutationResult<SourceRecordView>>` creates a new version, resets verification and external sharing, and never changes prior content versions.
- `verifyCareerSource(id: string, expectedRevision: number): Promise<MutationResult<SourceRecordView>>` verifies only the exact current revision shown to the user. External-sharing permission is a distinct mutation with the same concurrency guard.
- `deleteCareerSource(id: string, expectedRevision: number): Promise<MutationResult<SourceRecordView>>` applies the accepted logical-delete policy and preserves historical content. No destructive cascade is inferred from this method name.
- `selectExternalCareerContext(sourceIds: string[]): Promise<ExternalCareerContext[]>` returns only current, non-deleted, verified, explicitly shareable versions. Output omits provenance paths, contact details and unrelated private fields. P1 tests this selector locally; it sends nothing.
- `saveMasterResume(expectedRevision: number, input: MasterResumeContent): Promise<MutationResult<MasterResumeView>>` atomically saves validated structured content while preserving item IDs. Reorder changes order, not identity.
- `createContentSnapshot(input: SnapshotInput): Promise<ContentSnapshot>` and `readContentSnapshot(id: string): Promise<ContentSnapshot | null>` operate on copied content; no public update method exists.

Task 1 must enumerate the concrete properties of each named input/view type in `p1-foundation.md`. Task 3 defines those exported types in the mapped domain files before Tasks 4–5 consume them. A signature above is not permission to fill unspecified product fields by guessing.

For all mutations, parse and validate on the server and apply concurrency checks inside the transaction. Proposed HTTP outcomes: success `200`/creation `201`, validation `400`, not found `404`, conflict `409`, origin rejection `403`, database unavailable `503`. The accepted contract must define nullable/empty fields, date precision, size limits, supported URL schemes and relationship constraints before endpoints are implemented.

## Execution tasks

### Task 1 — Close P1 prerequisites and document the runnable contract

**Files:** create the contracts and ADRs above; update `README.md` with document links. Do not change the original specs merely to imply acceptance.

**Consumes:** roadmap D1–D6/D15–D16, specification §§2–5/7–8. **Produces:** accepted runtime/setup, domain property lists, ER diagram, mutation/delete/verification matrix, section schema and backup envelope contracts.

- [ ] Inspect the current environment and current official compatibility documentation; record chosen supported versions, package manager, database image/extension and setup commands. Avoid installing until implementation is authorized.
- [ ] Write the exact source relationships and résumé section fields with positive/negative synthetic examples. Include partial dates, missing outcomes, empty sections, Unicode and long pasted text; never require invented metrics.
- [ ] Record delete behavior for roles with accomplishments, referenced skills/projects and snapshot evidence. A rejected delete must leave every record intact.
- [ ] Record the future application/answer/submission version model, operation-attempt/reservation boundary and backup envelope. Distinguish accepted rules from later gates.
- [ ] Resolve consequential entry decisions with the owner and record acceptance. Verify each roadmap P0 example has an unambiguous disposition before dependent schema work.

**Acceptance:** no unresolved field/property or lifecycle assumption remains in the P1 types, schema or UI. Decisions affecting later phases have explicit contracts or a gate that prevents premature tables/features. No implementation code is required to complete this task.

### Task 2 — Deliver the local app and database with executable checks

**Files:** root configuration, Compose, app shell/navigation, `src/server/config.ts`, DB client, test configs and README from the file map.

**Consumes:** Task 1 runtime/config contract. **Produces:** one documented local startup path and `typecheck`, `lint`, `test:unit`, `test:integration`, `test:e2e`, `build`, `db:migrate`, `dev` and `start` package scripts. Commands below use `PM` to mean the package manager selected in Task 1; replace it with that exact executable in the README.

- [ ] Establish meaningful configuration checks: missing DB configuration yields a redacted actionable error; test configuration cannot target the user's primary database.
- [ ] Scaffold the selected app stack and accessible navigation. Only Master Résumé and Career are working feature destinations in P1; unfinished destinations must be clearly labeled and must not appear to work.
- [ ] Configure loopback app binding and DB port publishing, persistent local volume, health check and migration connection. Generate `.env.example` without real keys/passwords; ignore actual env/data/test artifacts.
- [ ] Add Vitest and Playwright harnesses; use a separate test database and deterministic teardown confined to that database. Prove the app can start without AI credentials.
- [ ] Run `PM run typecheck`, `PM run lint`, `PM run build` and the shell/config checks; document the exact startup/migration sequence and its expected output. Commit this independently reviewable deliverable when implementation is authorized.

**Acceptance:** documented startup reaches the app, PostgreSQL reports ready and pgvector extension availability is checked. Database unavailability has a recoverable screen/message. No database/AI secret is in browser responses, bundles or logs. Normal stop/start preserves the volume; instructions do not routinely delete it.

### Task 3 — Persist stable content versions and immutable snapshots

**Files:** domain schemas/contracts, DB schema/migrations, `src/server/content/service.ts`; `tests/unit/content-schema.test.ts`, `tests/integration/content-versions.test.ts`, `tests/integration/migrations.test.ts`.

**Consumes:** accepted Task 1 property lists and Task 2 DB harness. **Produces:** exported domain types, revision checks, snapshot services and relational constraints used by Tasks 4–6.

- [ ] Add failing validation cases for missing required fields, duplicate item IDs, invalid dates/URLs, broken relationships and unsupported content schema versions; add passing partial-data fixtures from Task 1.
- [ ] Add failing real-DB scenarios: two mutations expecting the same revision yield one success/one conflict; transaction failure leaves no partial version; changing/deleting a source leaves snapshot text unchanged.
- [ ] Implement Drizzle migrations, required constraints and transactional services. Enforce the master singleton and stable identities in persistence, not just UI state. Keep snapshots immutable through supported write paths.
- [ ] Run `PM run test:unit -- tests/unit/content-schema.test.ts` and `PM run test:integration -- tests/integration/content-versions.test.ts tests/integration/migrations.test.ts`; first confirm meaningful failure, then pass. Configure Task 2 scripts to forward these file arguments.
- [ ] Verify migrations on a fresh test DB, migration tracking on repeat invocation, and restart persistence. Commit the schema/service deliverable.

**Acceptance:** stale writes cannot win; version history and snapshot contents remain independent of current sources; invalid relationships cannot be committed; all writes validate JSON schema versions. Migration commands neither reseed nor erase user data when rerun.

### Task 4 — Career CRUD, verification and shareability

**Files:** `src/server/career/service.ts`, career routes/schema/editor/page; `tests/integration/career-service.test.ts`, `tests/integration/career-routes.test.ts`, `tests/e2e/career.spec.ts`.

**Consumes:** Task 3 types/transactions. **Produces:** durable career management and the local `selectExternalCareerContext` contract for P3.

- [ ] Add failing cases named `new_source_is_unverified_and_local_only`, `content_edit_requires_reverification`, `verification_rejects_stale_revision`, `deleted_or_private_source_is_not_external_context`, and `parent_delete_obeys_relationship_policy`; assert both persisted state and selection output.
- [ ] Implement create/list/edit/delete for roles, projects, skills and accomplishments with accepted relational links. Keep contribution, technical decisions and outcomes explicit; allow unknown/absent details under the accepted schema.
- [ ] Implement separate current-revision verification and sharing actions with clear UI copy. Creating/editing text alone must not imply either action. External context must include the precise verified version and only allowlisted fields.
- [ ] Add route validation/origin tests and a browser scenario that creates, edits, verifies, permits sharing, reloads, then deletes a source. Inject DB failure and stale update; retain typed input with a clear error/conflict state.
- [ ] Run the career integration/browser cases and relevant type/lint checks; commit the feature.

**Acceptance:** each agreed career type supports durable CRUD. Provenance and verification/shareability state are visible. Editing a verified source creates an unverified/local-only revision; no historical text changes. Request payloads with forged verification flags cannot bypass dedicated server actions.

### Task 5 — Structured master résumé editor

**Files:** résumé schema/service/editor/page/route; `tests/unit/resume-schema.test.ts`, `tests/integration/master-resume.test.ts`, `tests/e2e/master-resume.spec.ts`.

**Consumes:** Task 3 types/snapshot primitives and accepted Task 1 section contract. **Produces:** validated master content with stable identifiers for P2/P4; no tailoring or PDF yet.

- [ ] Add failing cases `single_master_is_enforced`, `reorder_preserves_section_and_item_ids`, `stale_save_does_not_overwrite`, `source_edit_does_not_rewrite_master`, and `master_edit_does_not_rewrite_snapshot` with exact before/after field comparisons.
- [ ] Implement structured contact/experience/skills/education/projects and the accepted optional/custom sections. Support dynamic item lists and explicit order without tying identity to array position. Preserve text such as names with accents and multiline bullets.
- [ ] Implement form validation and an explicit Save workflow with saving/saved/error/conflict feedback. Full autosave belongs to P2; P1 must warn about unsaved navigation and retain failed-save input. Do not imply live template preview is available yet.
- [ ] Add browser coverage for add/edit/remove/reorder, reload persistence and two-tab conflicts, plus keyboard access and linked validation messages.
- [ ] Run résumé unit/integration/browser tests, typecheck and lint; commit the editor.

**Acceptance:** all agreed master fields can be edited manually; one saved master survives restart; adding/reordering items preserves IDs; invalid data cannot bypass server validation. Career edits do not mutate master text, and editing master text does not mutate a stored historical fixture.

### Task 6 — Stage owner data safely and verify the P1 handoff

**Files:** `docs/local-data/README.md`, ignored local candidate files, synthetic fixtures, `tests/e2e/p1-foundation.spec.ts`, and final README/contract updates. Personal data is not committed.

**Consumes:** Tasks 2–5. **Produces:** reviewed local candidate records or an explicit pending-review inventory, reproducible P1 check evidence and P2/P3 handoff contracts.

- [ ] During authorized implementation, retrieve the specific owner-supplied résumé or accept an owner-provided local copy. Extract candidate fields locally; record document provenance. No employer accomplishments absent from the source are invented.
- [ ] Stage candidates as unverified/local-only; present field-by-field review with corrections. Test repeat staging against the accepted duplicate/import policy so re-running does not silently duplicate or overwrite records. Use synthetic fixtures to verify this behavior without publishing personal material.
- [ ] Leave any unconfirmed facts pending; completion of a verification UI does not imply the owner has verified its contents. Record missing source details separately rather than filling them from assumptions.
- [ ] Run the complete P1 checks: `PM run typecheck`, `PM run lint`, `PM run test:unit`, `PM run test:integration`, `PM run test:e2e`, `PM run build`. Exercise app/DB restart, unavailable DB recovery and manual editing with no external network/API credentials.
- [ ] Update README and contracts with exact setup/check commands, local data locations, environment troubleshooting, known limitations and entry contracts for P2/P3. Commit documentation and synthetic fixtures only.

**Acceptance:** the owner can inspect/correct/verify staged facts and distinguish unresolved candidates. The app makes zero paid API calls; tests require no AI keys. Local data and secrets are excluded from version control. If owner verification is outstanding, report that specific data-readiness gate rather than claiming verified seed data is complete.

## Phase exit and handoff

P1 is technically complete when all six task deliverables and applicable checks pass, the clean-start/restart path is documented, version/privacy/validation invariants are demonstrated against PostgreSQL, and unresolved candidate facts are visibly gated. Verified seed-data readiness is a separate owner-dependent check and must be reported accurately.

P2 consumes stable résumé/source IDs, validated JSON shapes, singleton master read/write, revision-aware mutation outcomes and immutable snapshot primitives. P3 consumes verified/shareable source version queries and the operation/reservation/backup contracts; it still must implement budget logic before introducing paid calls. Neither phase may infer completion of an unimplemented feature from a contract document.

The next action is review of this document and closure of its Task 1 entry gates. No dependencies were installed, runtime versions verified, résumé fetched, database created or implementation code written while preparing this plan.
