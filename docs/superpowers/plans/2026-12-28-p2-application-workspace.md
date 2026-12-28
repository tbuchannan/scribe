# P2 Application Workspace Implementation Plan

> **For agentic workers:** Use executing-plans to implement this plan task-by-task. Implementation is authorized by the owner's instruction to begin P2; do not stop at documentation.

**Goal:** Persistent applications and independent manual questions, with autosaved drafts, duplicate warnings, explicit status transitions and immutable manual approvals/submission records.

**Architecture:** Extend the existing local Next.js/Drizzle monolith. Application metadata, résumé drafts and each question have separate optimistic revisions so unrelated operations do not block one another. Every server mutation uses existing local-origin and validation boundaries.

**Tech Stack:** Existing pinned dependencies; no new provider or paid request.

**Spec:** [PROJECT-SPEC.md](../../../PROJECT-SPEC.md), [overall roadmap](2026-12-27-scribe-implementation-plan.md), P2.

## Constraints and decisions

- Company, position and full job description are required at application creation. Warn on Unicode/case/whitespace-normalized exact matches; allow reopening or explicitly creating a distinct application.
- Status transitions: Draft → Submitted/Archived, Submitted → Draft/Archived, Archived → Draft. Reopening never modifies previous submissions. Submission is manual and may contain no résumé/approved answers; the user determines what was externally submitted.
- Start each application résumé draft as an independent copy of the saved master; record its master revision. Later master edits never overwrite it. Application drafts remain manually editable; tailoring/finalization/PDF remain P4.
- Questions may belong to an application or standalone preparation. Each question owns current constraints and answer draft, with an independent revision. Empty unfinished drafts may persist. Approval requires nonempty question/answer and creates an immutable snapshot; edits never modify prior approvals.
- Question limits are optional positive integer word/character/sentence maxima; tone is optional text. P2 shows limits with no generation. A hard limit must pass before approval; counting uses whitespace-separated words, Unicode code points, and nonempty sentence segments split on `.?!`.
- A question configured for standalone preparation must not require or claim job-description context.
- Autosave after 600ms of inactivity, one in-flight save per editor, continue accepting edits while saving. Failed/conflicting writes preserve input, stop automatic retries, and offer explicit retry or deliberate reload. In-flight responses never reset newer input.
- Unsaved edits retain the existing navigation guard; persist-before-navigation is preferred. Manual explicit Save remains available. Unapproved drafts never appear in the local approved-answer list.
- Submitted-material snapshots are immutable and capture the current application, résumé draft, question texts/constraints and approved answers; they are records of manual preparation, not P4 finalized PDFs.

## Review focus

1. Concurrent metadata, résumé and question changes must not overwrite one another.
2. An edit made during a slow save must remain visible and be saved next, not reset by the first response.
3. Conflict/network failure must preserve the local input and never enter an automatic retry loop.
4. Reopening and editing submitted applications must not change old submissions or approvals.
5. Duplicate normalization and search must treat `%`/`_` as literal text and still permit legitimate reapplications.

## Tasks and acceptance

- [ ] **1. Persistence and domain rules.** Create `src/features/applications/schema.ts`, `src/server/applications/store.ts`, extend `src/server/db/schema.ts` and generate a forward migration. Add unit and real PostgreSQL tests before implementation. Acceptance: duplicates, copied master, revision conflicts, relationships, status transitions, immutable approvals/submissions, and standalone records pass.
- [ ] **2. Server endpoints.** Add application list/create/get/update/status/résumé routes; question list/create/get/update/approve routes; approved-answer list route. Reuse existing bounded JSON/origin/error handling. Acceptance: forged fields, wrong IDs, stale revisions and invalid relationships cannot change data.
- [ ] **3. Autosave and workspace UI.** Add `src/lib/use-autosave.ts`, application list/detail, structured résumé draft editor, independent question editors, standalone page and local approved-answer list. Update navigation and overview. Acceptance: reload persistence, in-flight edits, per-question failure, retry, duplicate override, status history and manual approvals work in Chromium without AI.
- [ ] **4. Verify and handoff.** Run lint/typecheck/full unit+integration/browser suites/build, migrate primary local DB, inspect responsive layout, and request a fresh final code review. Commit the P2 result and push its branch. Report remaining P1 environment/owner-verification gates separately; do not claim they were resolved by P2.

Future AI operations/budget and backup implementation remain P3/P7. P2 introduces immutable approved/submission records needed now rather than speculative paid-operation tables.
