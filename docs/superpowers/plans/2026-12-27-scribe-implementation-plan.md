# Scribe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the documented private job-application assistant in testable phases, resolving the requirements below before their dependent implementation begins.

**Architecture:** A local Next.js App Router monolith owns PostgreSQL/pgvector persistence, external AI requests, and HTML-to-PDF rendering. Feature modules share immutable content versions, server-validated mutations, and one metered AI gateway. Persistent application drafts precede AI workflows.

**Tech Stack:** TypeScript, Next.js, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod, Drizzle, PostgreSQL/pgvector in Docker Compose, Vitest, Playwright; OpenAI embeddings and one generative provider. Runtime/package versions and provider/model selection remain decision gates, not verified recommendations in this review.

**Spec:** [PROJECT-SPEC.md](../../../PROJECT-SPEC.md), [GLOSSARY.md](../../../GLOSSARY.md), [PROJECT-NOTES.md](../../../PROJECT-NOTES.md), and [ADRs 0001–0004](../../adr/).

Status: proposed plan, 2026-12-27. Documentation only; no implementation has started. Proposed defaults below are recommendations, not newly agreed requirements. Split phases into focused execution plans when their decision gates close; inventing exact code signatures now would conceal unresolved contracts.

## Global Constraints

The following requirements are quoted from the specification:

- “Next.js App Router monolith and TypeScript.”
- “Local PostgreSQL + pgvector in Docker Compose; Drizzle ORM for types, migrations and database access.”
- “Start with one generative provider; no specific generative model is locked yet.”
- “Run backend integrations only on the server.”
- “Keep API keys in a local .env file outside source control, with a non-secret example config.”
- “Bind local access by default.”
- “Do not mutate the master résumé.”
- “Switching templates requires no AI calls.”
- “Unapproved drafts never appear in answer bank retrieval.”
- “Default monthly budget is $10, configurable.”
- “No unverified seed facts should be treated as authoritative until reviewed.”

All phases also inherit the exclusions in specification §1: manual external submission, one user, no account framework, cloud deployment, scraping, extension, recruiting CRM, microservices, queues, or dedicated vector database. Every phase includes focused verification and documentation, not a deferred testing phase.

## Review Focus

1. A slow AI response returns after an edit, deletion, or second request: preserve newer work and prevent stale results from becoming current. Owned by P2, P3, P6.
2. A process exits after a provider may have charged but before recording completion: retain an uncertain usage/reservation state and prevent automatic duplicate dispatch. Owned by P3.
3. Editing a question, career source, or master résumé changes the meaning of an existing reference: preserve historical text and exclude obsolete vectors. Owned by P1, P3, P5.
4. Long Unicode text, unbroken URLs, and missing fonts produce a clipped or reordered PDF: report overflow and preserve selectable text. Owned by P4, P6.
5. Invalid backup data or restore interruption encounters existing records: preserve the original dataset, omit secrets, and require no paid re-embedding to recover. Owned by P7.

## Repository findings and evidence

Reviewed every tracked file at baseline commit `e55c62a`: `README.md`, empty `AGENTS.md`, both specifications, glossary, interview notes, and all four ADRs. Hidden-file inventory revealed no additional project material outside Git internals. The initial working tree was clean.

- The repository is documentation only: 10 tracked files; no source, package manifest/lockfile, runtime config, Compose file, migrations, tests, CI, or `.gitignore`. There is no existing implementation to preserve or executable behavior to validate.
- `PROJECT-SPEC.md` and `Scribe-Project-Spec.md` have identical SHA-256 hashes. They do not currently disagree, but two editable copies create an authority problem.
- `README.md` contains only the project name. `AGENTS.md` supplies no project rules. ADRs record consistent high-level decisions but omit status/date/context/consequences and links to verification; they do not settle the operational questions below.
- The specification is broadly consistent with the notes and ADRs. The principal issues are ambiguous contracts and sequencing, rather than competing architecture choices.
- The linked seed résumé is explicitly deferred to implementation in specification §8; it was not fetched or treated as verified career evidence. The named employers in notes round 9 are not sufficient to seed accomplishments, dates, metrics, or confidential details.

### Inconsistencies and reconciliation proposals

| ID  | Evidence                                                                                                                                | Consequence                                                                     | Proposed resolution                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Two identical specification files; neither defines precedence                                                                           | Future changes can diverge silently                                             | Designate `PROJECT-SPEC.md` authoritative; replace the duplicate with a pointer after review. Keep notes as decision history and link accepted ADRs.                                       |
| C2  | Glossary “Résumé Revision” allows additions/removals; spec §2 and notes round 3 list a narrower per-section action set                  | Validators cannot infer whether insertion/deletion is allowed                   | Define a section/action matrix before review implementation. Initially restrict AI to the listed permissions; require an explicit decision before adding/removing bullets or sections.     |
| C3  | Spec §8 places workspace persistence/autosave after résumé and answer workflows; §2 requires application-backed snapshots and questions | Early phases would need disposable scaffolding or fail persistence requirements | Move the basic workspace and autosave before AI; retain combined concurrency polish later. Move Classic live preview alongside its PDF renderer.                                           |
| C4  | Notes round 5 names five primary sections; spec §3 additionally requires Settings/usage through main navigation                         | Settings placement is ambiguous                                                 | Keep the five work areas and add a main-navigation Settings/usage entry; update the navigation description.                                                                                |
| C5  | Notes round 6 says log “results”; round 7 and spec §§3/5 prohibit retaining every rejected generation                                   | Raw response logging could contradict retention/privacy intent                  | Define results as outcome/status/error classification in usage logs; store only the current draft and explicitly approved/finalized content.                                               |
| C6  | Spec §2 uses “approved-question vectors”; §4 puts embeddings on Application Question; ADR 0003 excludes drafts                          | It is unclear whether questions become searchable merely by existing            | Embed a draft query when requested, but make a question searchable as an answer-bank candidate only through an eligible approved answer. Distinguish query caching from corpus membership. |

### Missing requirements and unresolved technical decisions

Each row must become an explicit contract or ADR at its gate. Recommendations are intentionally separable from existing commitments.

| ID / gate   | Missing contract and source of need                                                                               | Recommended decision or bounded investigation                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Acceptance evidence                                                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1 / P0     | Supported host OS, runtime, package manager, dependency versions and local launch topology (§5)                   | Target the owner's Windows environment first; select pinned supported versions and whether Next.js runs on host or Compose. Verify upstream compatibility during implementation.                                                                                                                                                                                                                                                                                                                     | Clean-machine setup checklist covering Docker, DB extension, browser/fonts, migrations and startup.                                                                       |
| D2 / P0     | Application transitions, submission timestamps, re-finalization and submitted-material identity (§§2/4; ADR 0004) | Immutable finalized versions; application points to current draft/latest final and separately records materials designated at submission. Editing after submission creates new work without replacing that designation. Specify reopening/archive rules and whether submission may omit a résumé.                                                                                                                                                                                                    | State-transition table and examples for two finals, resubmission, archival and answer-only applications.                                                                  |
| D3 / P0     | Approved answers versus mutable questions; variants versus reuse; historical source evidence (§4; ADR 0004)       | Snapshot question text/constraints with approval; keep immutable answer versions and explicit source-variant links. Associate unchanged reuse with an application without overwriting its source. Preserve evidence excerpts/version IDs when sources change.                                                                                                                                                                                                                                        | ER diagram and fixtures demonstrate changed/deleted questions and sources cannot rewrite history.                                                                         |
| D4 / P0     | Meaning of deletion across applications, questions, approvals, vectors and backups (§7)                           | Specify hide/archive versus destructive delete for each record; immediately remove deleted content from retrieval while keeping historical text independent. Do not choose cascades that erase unrelated standalone variants.                                                                                                                                                                                                                                                                        | Delete/reference matrix, explicit user copy, and orphan/history tests.                                                                                                    |
| D5 / P0     | Career verification and privacy approval (§§5/8)                                                                  | Mark imported facts unverified; exclude them from authoritative generation until confirmed. Reverify materially edited facts. Keep confidential facts non-shareable by default; define the external-request allowlist for generation and embeddings, including redaction of pasted job descriptions.                                                                                                                                                                                                 | Candidate-review workflow and exact expected payload fixtures; no fabricated seed facts.                                                                                  |
| D6 / P0     | Dynamic sections versus fixed AI permission/template sets (§§2/3)                                                 | Distinguish manually editable section types from AI-eligible fields. Specify ordering, optional sections, empty content and unsupported custom-section rendering. Preserve existing IDs through reorder/edit.                                                                                                                                                                                                                                                                                        | Section schema and action matrix resolve C2, with positive/negative examples.                                                                                             |
| D7 / P3     | Model, pricing bounds, limits, timezone/month boundary and settings changes (§§5/6/10)                            | Select one provider/model; verify prices and tokenizer/input limits from official sources then. Version rate cards, cap input/output, use decimal/integer currency units, set a documented billing timezone; reject unpriced models. Define budget reductions with active reservations.                                                                                                                                                                                                              | Price fixtures, token/cost formulas and midnight/month-boundary and concurrent-admission tests. No current prices assumed by this plan.                                   |
| D8 / P3     | Failure usage, retry, cancellation and crash recovery (§§3/6)                                                     | Persist operation ID and attempt IDs before dispatch; reserve each potential billable attempt. Do not auto-retry ambiguous dispatches. Hold conservative uncertain cost until reconciled; distinguish malformed output, provider rejection and unknown completion.                                                                                                                                                                                                                                   | Failure-state table and restart tests prove neither double dispatch nor premature budget release.                                                                         |
| D9 / P2     | Autosave order, multiple tabs and long-running operation ownership (§3)                                           | Revision-based optimistic concurrency, visible saving/saved/error status, and input revisions attached to operation results. Choose debounce/flush behavior explicitly; define interruption behavior without adding a queue.                                                                                                                                                                                                                                                                         | Reload, out-of-order writes, tab conflict, navigation and late-response tests.                                                                                            |
| D10 / P3    | Exact embedding input, identity, invalidation, model migration and pending failures (§§5/7)                       | Cache by exact normalized embedded text plus model/dimensions and preprocessing version. Invalidate synchronously before refresh; track pending/failed/current states. Deliberate migration never compares mixed vector spaces.                                                                                                                                                                                                                                                                      | Duplicate-save, failed-refresh, delete-during-request and partial migration fixtures.                                                                                     |
| D11 / P3/P5 | Ranking metric, thresholds, variants in top three, empty corpus, corpus size and relevance evaluation (§§2/10)    | Start exact search; define score direction and deduplication of questions/variants. Build a reviewed set of paraphrases, unrelated questions and context-dependent false friends before choosing thresholds. Include approved-only manual text search.                                                                                                                                                                                                                                               | Evaluation fixture set, agreed retrieval-quality target and measured results; no invented similarity cutoff.                                                              |
| D12 / P5    | Hard/soft answer constraints and manual-only authoring (§2)                                                       | Define Unicode character/word/sentence counting, simultaneous limits, empty input, oversized prompts, tone semantics and validation after manual edits. Allow manually authored answers and approval to bootstrap the bank without paid calls; copying drafts remains allowed with clear status.                                                                                                                                                                                                     | Boundary fixtures, invalid constraint handling and unchanged reuse that violates new limits visibly flagged.                                                              |
| D13 / P4    | Page size, typography, reading order, preview fidelity and historical template preservation (§2; ADR 0001)        | Propose US Letter for owner confirmation; version template assets/fonts/styles with renderer compatibility. Define whether visual equivalence, rather than byte-identical PDF output, is required. Detect actual PDF page count plus clipping, not CSS height alone.                                                                                                                                                                                                                                 | Golden historical fixture survives a new template release; all layouts have text-extraction and overflow checks.                                                          |
| D14 / P1/P7 | Local threat boundary, offline/degraded UX, diagnostics and accessibility (§§1/5/7)                               | Bind app and DB to loopback; validate mutation origin and inputs without an auth framework. Escape pasted text; restrict PDF rendering to controlled content. Define payload-free logs, unavailable DB/API messages, keyboard/focus requirements and offline manual operations.                                                                                                                                                                                                                      | Network/bundle/config inspection, hostile-text fixtures, keyboard walkthrough and provider-down workflow.                                                                 |
| D15 / P0/P7 | Backup format/version, compatibility, restore atomicity and costs (§7)                                            | Version a complete logical export with relationships, approved/draft snapshots, vectors/model metadata, template dependencies, settings and usage/reservations; omit keys. Validate before mutation, take a pre-restore backup, restore transactionally under exclusive maintenance, and reconcile interrupted operations without replay. An older backup must not reset known current-month spend; retain/reconcile post-backup usage or block paid calls until reconciled on a fresh installation. | Round-trip into a fresh DB; incompatible, corrupt and interrupted restore preserve original data and trigger zero AI calls. Document sensitive plaintext backup handling. |
| D16 / P0/P6 | Acceptance scale/performance envelope and release definition (§9)                                                 | Agree representative dataset size and latency expectations for local CRUD/search/preview; separate provider latency. All three templates, backup/restore and accessibility are release requirements despite “polish” labeling.                                                                                                                                                                                                                                                                       | Written benchmark fixtures/targets and full §9 traceability; no unsupported schedule estimate.                                                                            |

Structural validation can reject unknown source IDs, forbidden fields, fabricated skill selections and missing evidence. It cannot prove the truth of arbitrary prose merely because a valid source ID is attached. The acceptance requirement to reject unsupported claims therefore needs both deterministic checks and deliberate human review of adversarial examples; no phase promises an automated factual guarantee.

## Proposed module and artifact boundaries

These are proposed paths, since the repository has no code conventions. Exact schemas/interfaces are P0/P1 deliverables; do not implement across an unresolved boundary.

| Proposed path                                                                                      | Responsibility and shared contract                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`                                                                                         | Dashboard, applications, master résumé, career, answer bank and settings routes; thin server endpoints and UI composition.                                                            |
| `src/features/career/`, `src/features/resume/`                                                     | Verified/shareable career facts and stable résumé content IDs; constrained revision review and immutable finalized content.                                                           |
| `src/features/applications/`, `src/features/answers/`                                              | Versioned drafts, state transitions, question constraints, immutable approvals, variants and submission associations.                                                                 |
| `src/server/db/`, `drizzle/`                                                                       | Database schema, migrations, transactions and repository boundaries; no direct client DB access.                                                                                      |
| `src/server/ai/`, `src/server/usage/`                                                              | Embedding/generation adapters, payload selection, structured validation, operation attempts, durable reservations and reconciliation. Every external AI request crosses this gateway. |
| `src/server/search/`                                                                               | Exact vector search, query cache and approved-only corpus eligibility, with freshness/model checks.                                                                                   |
| `src/resume-templates/`, `src/server/pdf/`                                                         | Versioned presentation assets and controlled server rendering; common preview/print content contract.                                                                                 |
| `src/server/backup/`                                                                               | Versioned export, validation, exclusive restore and recovery.                                                                                                                         |
| `tests/unit/`, `tests/integration/`, `tests/e2e/`, `tests/fixtures/`                               | Pure validation, real PostgreSQL/pgvector integration, mocked-provider browser workflows and PDF/history/restore fixtures.                                                            |
| `compose.yaml`, `.env.example`, `.gitignore`, package manifest/lockfile, test configs, `README.md` | Reproducible local operation, secret exclusions and documented check commands; introduced with P1.                                                                                    |
| `docs/adr/`, `docs/contracts/`                                                                     | Accepted decisions, state/relationship matrices, provider/operation/search/backup contracts and traceable acceptance fixtures.                                                        |

## Phases, dependencies and exit criteria

Dependency graph: **P0 → P1 → P2 → P3 → {P4, P5} → P6 → P7**. P4 and P5 share contracts and can be scheduled independently after P3; this is a dependency statement, not authorization to launch parallel agents. Backup format is designed in P0/P1, even though the restore UI completes in P7.

### P0 — Reconcile requirements and freeze core contracts

**Depends on:** this review. **Deliverables:** canonical-document proposal, ER diagram, state/action/delete matrices, versioned snapshot and backup design, accepted decisions for D1–D6/D15–D16, and gate owners for later decisions. Update glossary with résumé draft, submission materials, source version, operation attempt and embedding state where adopted.

- [ ] Resolve C1–C6 in documentation; preserve interview history and add ADR status/context/consequences without rewriting accepted architecture.
- [ ] Record owner choices for consequential workflow/privacy/page-size decisions; bound implementation research for provider and rendering choices.
- [ ] Walk through an application with multiple finals, changed question/source, unchanged answer reuse, deletion, and restore on paper.

**Acceptance:** every example has an unambiguous record owner and lifecycle; each open decision has a phase gate; no schema-critical decision is deferred past P1. No API call or implementation code is necessary for this phase.

### P1 — Runnable local foundation and verified career data

**Depends on:** P0. **Deliverables:** app shell, local DB/extension/migrations, selected package/runtime versions, configuration and test harness; master résumé and career CRUD; verification/shareability controls; versioned content and history schema, operation/reservation schema, and backup schema envelope.

**Consumes:** D1–D6 and logical backup contract. **Produces:** stable IDs, revisions, immutable snapshot primitives and verified/shareable source queries used by all later phases.

- [ ] Create a repeatable local startup and migration path; bind services locally and keep keys server-only and ignored.
- [ ] Add structured master résumé and career editors with validation, dynamic sections, stable item ordering and source verification.
- [ ] During implementation, obtain the owner-supplied résumé and stage only sourced candidate facts; request verification before those facts become AI context. Do not infer absent employer experience.
- [ ] Verify CRUD against real PostgreSQL, snapshot independence, deletion rules and configuration failure states.

**Acceptance:** a documented clean setup starts successfully; invalid records are rejected server-side; data survives restart; source reorder preserves IDs; unverified/non-shareable facts are excluded by the context selector. No provider is needed. Initial tests run without secrets; setup instructions include database recovery precautions before destructive commands.

### P2 — Persistent applications and manual preparation workspace

**Depends on:** P1. **Deliverables:** application create/list/search/reopen, non-blocking duplicate warning, status transitions, résumé draft and multiple question/draft-answer persistence; manual editing; autosave state and revision conflicts; initial dashboard/navigation/settings defaults.

**Consumes:** stable records/snapshots. **Produces:** application/question/draft IDs and revision-aware save/result contracts for AI workflows.

- [ ] Implement the basic workspace before tailoring, including standalone questions and manual-only authoring/approval contracts.
- [ ] Define duplicate normalization and prove legitimate reapplications remain possible; implement the approved status/submission matrix.
- [ ] Exercise reload, failed save, out-of-order responses, multi-tab conflict and navigation while saving. Preserve unsaved input visibly when persistence fails.

**Acceptance:** an application and multiple drafts survive reload/restart; duplicate warning offers reopen or create distinct; invalid transitions fail without mutation. A stale save cannot replace a newer revision, and standalone preparation requires no dummy company/job description. All operations remain free of AI charges.

### P3 — Metered AI gateway and fresh semantic retrieval

**Depends on:** P2. **Deliverables:** one embedding adapter and one generation adapter, validated provider configuration, payload allowlists, persistent operation/attempt lifecycle, atomic budget reservation/reconciliation, exact pgvector queries, embedding cache/freshness state, settings and basic usage visibility. Close D7–D11 before the dependent behavior ships.

**Consumes:** revision-aware source/question inputs and verification filters. **Produces:** embedding references and ranked eligible source IDs; validated provider results tied to input revision; durable usage entries for every dispatched attempt.

- [ ] Verify provider capabilities/prices/version compatibility from current primary documentation during implementation; pin supported models and pricing metadata.
- [ ] Put budget admission before every paid request, including imports, query embeddings, refreshes and retries. Block unpriced/unbounded requests. Test against a fake adapter before any live call.
- [ ] Test two requests competing for the last available budget, success/failure/timeout/cancel/crash, settings/month-boundary changes and known versus unknown usage.
- [ ] Implement exact search with model/dimension checks and synchronous invalidation. Test unchanged-text reuse, changed-text failure, deletion mid-flight and deliberate model migration.
- [ ] Build the retrieval evaluation corpus and manual-search fallback; show no candidates rather than padding results with irrelevant answers. Keep corpus eligibility separate from query embeddings.

**Acceptance:** committed spend plus reservations never admits a request beyond the configured estimate-based budget; uncertain charge outcomes remain visible and conservatively accounted for. No automatic ambiguous retry occurs. Paid requests are impossible outside the gateway. Changed/deleted/unverified/non-shareable sources and incompatible vectors cannot be current matches. Manual reads/edits/copy/export paths remain available when AI is disabled or budget-blocked. Mock tests cover all paths; live smoke tests are opt-in and metered.

### P4 — Grounded résumé review, Classic preview and PDF

**Depends on:** P3. **Deliverables:** job-description embedding/context retrieval (default five, configurable), bounded tailoring prompts, strict section/action/source validation, missing-context flags, revision review, targeted bullet regeneration, immutable finalization, versioned Classic template, live preview and local PDF export. Resolve D13 before rendering acceptance.

**Consumes:** application draft revision, verified source versions, provider gateway and template contract. **Produces:** reviewed draft and finalized content/template snapshots, never changes to the master.

- [ ] Build the full review loop: original/suggested/source display, accept/reject/edit, Accept All for valid suggestions, and single-bullet regeneration.
- [ ] Test malformed output, forbidden title/date/contact/layout changes, unsupported skills, unknown IDs, contradictory revision actions and prompt-injection text. Verify missing evidence flags rather than invented claims.
- [ ] Finalize only explicit reviewed content. Preserve pending/rejected state correctly across reload; stale results never overwrite edits or change a finalized snapshot.
- [ ] Render preview/PDF from the same content and versioned template assets; test page count, clipping, text extraction, links and Unicode/long-string fixtures.

**Acceptance:** individual review and regeneration preserve unrelated content and master data; user sees evidence and unresolved requirements; overflow blocks a successful one-page export until corrected, without silently deleting content. PDF contains selectable approved text and no review/source annotations. Switching/rendering requires zero AI calls. Source/master edits do not change the historical content or selected template version.

### P5 — Approved answer bank, reuse and adaptation

**Depends on:** P3; P4 is not required. **Deliverables:** search-first question workflow; up to three relevant approved results, unchanged reuse, adaptation/new generation, constrained draft editing/regeneration/copy/approval, immutable variants, application associations and complete standalone operation. Close D11/D12 evaluation and constraint rules.

**Consumes:** query embedding cache, approved-only eligibility, revision-aware drafts and gateway. **Produces:** approved answer/question snapshots and reusable variant lineage, with no redundant embedding at approval.

- [ ] Show retrieval results or an explicit empty/unavailable state before the user's choice to reuse/adapt/generate; never generate or approve based solely on score.
- [ ] Test manual answer creation/approval, zero-generation reuse, adapted variants, shared question embeddings, edited questions and multiple versions in results.
- [ ] Enforce/count word/character/sentence constraints using the agreed rules, including manual edits; surface context/tone requirements and limit violations without hidden truncation.
- [ ] Test no job description, no approved corpus, budget/provider failure, deleted/unapproved content, false-positive similarity and changed question text after approval.

**Acceptance:** approved material alone appears in the bank; unchanged reuse invokes no generation, and approval reuses a compatible unchanged question embedding. Adaptation preserves the source and correct application association; later question/source edits cannot rewrite approved history. Failures preserve the current draft and allow targeted retry. Manual search/copy works without a fresh paid embedding.

### P6 — Combined workflows, all templates and release UX

**Depends on:** P4 and P5. **Deliverables:** integrated operation states in one workspace, Modern/Compact templates and shared selector/preview, full settings/usage/dashboard, historical-material inspection, accessibility and local performance evidence.

- [ ] Run simultaneous résumé generation and several independent questions; fail one operation while others succeed, edit inputs during requests and navigate/reload mid-operation.
- [ ] Verify submission references the intended approved materials and later edits/re-finalization retain the submitted version.
- [ ] Apply overflow, text extraction and reading-order checks to all three layouts. Upgrade a template while historical fixtures remain on their old version.
- [ ] Verify daily/monthly totals by model/purpose reconcile with the ledger, keyboard/focus/error states work, and measured local behavior meets the P0 envelope.

**Acceptance:** question entry stays usable during generation, retries affect only failed operations, and stale results cannot overwrite newer work. All three named templates switch without AI and export searchable one-page PDFs for fitting fixtures; oversized fixtures are flagged. Required navigation and settings are reachable. Combined browser tests use mocked AI plus real local persistence.

### P7 — Backup/restore, recovery and full acceptance

**Depends on:** P6 and the backup contract designed in P0/P1. **Deliverables:** complete local export/restore UI, schema compatibility policy, maintenance/recovery flow, operator README, final acceptance report and optional metered live-provider smoke evidence.

- [ ] Validate an export before any overwrite; show required confirmation, create a recovery backup and acquire exclusive restore access. Ensure in-flight operations cannot mutate restored state.
- [ ] Round-trip every record class, standalone/application relationships, snapshots, evidence, templates, vectors and usage. Restore must not silently replay requests, spend money re-embedding, or reopen budget already consumed after an older backup.
- [ ] Inject bad references, unsupported versions, corrupt vectors, invalid content and a restore failure; verify no partial replacement and preserve the original dataset. Sanitize restored settings and never restore API keys.
- [ ] Run the full acceptance mapping below and document startup, seed verification, model changes, budget uncertainty, backup sensitivity and restore/recovery instructions.

**Acceptance:** fresh-DB restore reproduces functional relationships and historical renderability without keys or AI calls; rejected/failed restore preserves current data. Default checks are reproducible without provider credentials. Optional live calls, if used, go through the same budget gateway. All specification §9 checks pass before the release is considered complete.

## Acceptance traceability and verification strategy

| Specification §9 acceptance check, in original order                     | Owning phase(s) | Primary evidence                                                         |
| ------------------------------------------------------------------------ | --------------- | ------------------------------------------------------------------------ |
| Application create/reopen/duplicate/manual submission                    | P2, P6          | Database and browser lifecycle scenarios                                 |
| Real source tailoring; invalid/unsupported output                        | P3, P4          | Verified-source fixtures, parser/action checks and human evidence review |
| Per-revision review/regeneration; master unchanged                       | P4              | Review tests and before/after master snapshot comparison                 |
| Three layouts; no-call switch; searchable one-page PDF/overflow          | P4, P6          | Provider-call assertions, page/text/clipping fixtures                    |
| Several questions during résumé generation                               | P6              | Controlled delayed/failing mocked requests in browser                    |
| Paraphrase retrieval, unchanged reuse, adaptation preserving original    | P3, P5          | Real pgvector evaluation corpus and version/call-count assertions        |
| Standalone questions without description                                 | P2, P5          | Manual and generated standalone browser scenarios                        |
| Unapproved/deleted exclusion; changed embeddings                         | P3, P5          | Real database eligibility/freshness/race scenarios                       |
| Historical stability, reload persistence, targeted retry                 | P2, P4–P6       | Source-edit, reload, conflict and submission fixture tests               |
| Concurrent usage/reservations; secrets server-only                       | P1, P3, P6      | Transaction contention, crash tests and client/config inspection         |
| Backup/restore relationships                                             | P7              | Fresh-DB round trip and failed-restore preservation                      |
| Relational/structured validation, mocks, retrieval, persistence, PDF/E2E | P1–P7           | Phase-specific checks plus full release suite                            |

Proposed check commands to establish with P1 are `typecheck`, `lint`, `test:unit`, `test:integration`, `test:e2e`, and `build` through the chosen package manager. These commands do not exist yet and were not run for this review. Integration tests must use PostgreSQL with pgvector rather than substituting an in-memory database; ordinary tests use fake providers, not live AI. Each phase runs its relevant checks and fixes failures before dependent work starts.

## Delivery recommendation

Treat P0 as the next deliverable. Once its contracts are accepted, implement P1–P3 as the shared foundation, then deliver the two user-facing vertical slices P4/P5, followed by combined UX and recovery. This corrects the workspace dependency without widening product scope. No duration estimate is justified until setup assumptions, data verification effort and PDF/provider investigations are closed.

This plan ends at review. Implementation, dependency installation, résumé retrieval and paid API calls are outside the work performed in this task.
