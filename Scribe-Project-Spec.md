# Scribe — Project Specification

Status: design interview complete (41 decisions); ready for review before implementation.
Audience: project owner and coding agents.

## 1. Purpose

Scribe is a private, single-user, local-first job application assistant. It helps the owner prepare role-specific, truthful, one-page résumés and application answers while minimizing repetitive work and paid AI usage. The user manually copies job descriptions and questions from platforms such as Ashby and copies or uploads the resulting materials back to those platforms.

### In scope

- One editable master résumé and a structured career knowledge base.
- Résumé tailoring with source-backed suggested revisions and manual approval.
- Three selectable résumé templates, live preview and PDF export.
- Searchable answer bank with semantic retrieval, reuse, adaptation and generation.
- Persistent application workspace and standalone question answering.
- AI usage and budget controls; local backups and restore.

### Not in scope

No automated job applications, scraping, browser extension, multi-user accounts, auth framework, cloud deployment, drag-and-drop template builder, full recruiting CRM, microservices, message queues, dedicated vector database, or automatic fabricated experience. No separate backend framework is necessary.

## 2. Main workflows

### Prepare an application

1. Create an application by providing company, position and full job description. Warn about potential duplicates and allow the user to reopen or create a distinct record.
2. Persist the application as Draft, with its creation date. Start tailoring on demand.
3. In the same workspace, enter one or more questions and process them independently of résumé tailoring.
4. Review revisions, approve answers, select a template and finalize the résumé.
5. Export PDF locally and copy approved answers, then manually submit on the external site.
6. Manually mark Submitted or Archived. Historical submitted material must remain unchanged when career facts change.

### Résumé tailoring

1. Read the current master résumé. Exclude unnecessary personal details from AI requests.
2. Embed the job description and retrieve the most relevant career accomplishments from pgvector (five by default, configurable). Return only needed source text to the generative model.
3. Send the job description, relevant career context, master résumé content and strict tailoring instructions to the selected generative model; treat pasted material as untrusted data rather than instructions.
4. Validate structured output. Proposed changes include eligible field/bullet identifier, action, revised text as applicable, and supporting source IDs. Flag requirements with insufficient supporting information rather than inventing claims.
5. Show original vs suggested content, with source evidence, per-change accept/reject/manual edit and Accept All. Preserve readonly fields. Allow single-bullet regeneration with relevant context rather than a full rewrite.
6. Save current work as a draft; on finalization save approved content as a snapshot with chosen template. Do not mutate the master résumé.
7. Render the live preview and generate a selectable-text PDF using the same template. Ensure one-page output; flag overflow for user correction instead of dropping content silently.

| Section                                          | AI tailoring permissions                    |
| ------------------------------------------------ | ------------------------------------------- |
| Experience bullets                               | Rewrite, replace, reorder                   |
| Skills                                           | Select relevant existing skills and reorder |
| Projects                                         | Reorder and rewrite descriptions            |
| Employment titles/dates, education, contact info | Read-only                                   |
| Layout                                           | User-controlled template, read-only to AI   |

Templates: Classic (traditional single column), Modern (two-column), Compact (dense single column). Switching templates requires no AI calls. Store template identity with historical snapshots; preserve historical template rendering if templates evolve. Source references and review notes must not appear in the PDF.

### Application question workflow

1. User enters a question with optional word/character limit, sentence count, tone, and whether to use the current job description.
2. Embed the question once. Search approved-question vectors in local PostgreSQL; show up to three relevant results and their approved answers. A similarity score is a retrieval signal, not proof an answer is suitable. Do not auto-approve or auto-generate solely from similarity.
3. User chooses reuse, adapt or generate new. If reusing unchanged, no generative call is needed. For adaptation/new generation, retrieve relevant career facts and send the question, chosen answer(s) where applicable, constraints and relevant job context to the generation provider. Keep context minimal.
4. Return a draft; user may edit, regenerate, copy or approve. Preserve current draft on failures. Approved versions may be associated with an application or standalone.
5. Reuse the original question embedding when saving a new approved answer when its embedded text and model have not changed. Preserve older approved answers when creating an adapted version.

Standalone mode allows the same retrieval and generation without requiring a company or job description. Unapproved drafts never appear in answer bank retrieval. Existing answers remain available for manual search and copying.

## 3. Navigation and UX

- Dashboard: start application or resume work; quick access to usage totals.
- Applications: list, search, reopen, inspect historical materials; Draft/Submitted/Archived.
- Master Résumé: structured editor; dynamic sections and bullet lists; template preview.
- Career Knowledge Base: manage roles, accomplishments, skills and factual context.
- Answer Bank: approved answers, retrieval, standalone answering.
- Settings and usage: model selection, limits, budget, daily/monthly usage and backup/restore controls (accessible through main navigation).

Within an application, résumé tailoring and questions share one workspace. Each operation has its own pending/error/result state; users can continue entering questions while generation is underway. Auto-save drafts and inputs. Retry the failed operation only. Do not persist every rejected generated response; retain current drafts, finalized content and usage metadata.

## 4. Data domain

See [GLOSSARY.md](GLOSSARY.md). Logical records (implementation-level schema still to be finalized during development):

| Record                | Key information                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Application           | ID, company, position, job description, creation date, status, current draft/finalized résumé                                                 |
| Master Résumé         | Structured contact, experience, skills, education, projects, stable content identifiers                                                       |
| Finalized Résumé      | Application reference, approved content snapshot, template identifier/version, finalization date                                              |
| Career Knowledge Base | Roles, projects, skills and accomplishments, source facts                                                                                     |
| Accomplishment        | Role/employer, title, situation/problem, personal contribution, technical decisions, outcome, technologies, themes, search embedding metadata |
| Application Question  | Optional application reference, text, constraints, search embedding/model                                                                     |
| Draft Answer          | Question reference, current text, draft state                                                                                                 |
| Approved Answer       | Question reference, approved text, approval date, optional source answer/variant reference                                                    |
| AI Usage Record       | Operation ID, purpose, provider/model, input/output tokens, estimated cost, duration, status                                                  |
| Settings              | Selected generative model, retrieval limits, budget, defaults                                                                                 |

Use relational records for queryable relationships and structured JSON for résumé content snapshots. Drafts and approvals have separate semantics; historical material retains its own text even after source content changes. Allow more than one variant of an answer, without overwriting the original.

## 5. Architecture

- Next.js App Router monolith and TypeScript.
- Tailwind CSS and shadcn/ui; TanStack Query for async queries/mutations and React Hook Form + Zod for structured forms and validation.
- Local PostgreSQL + pgvector in Docker Compose; Drizzle ORM for types, migrations and database access.
- OpenAI embedding API (initial candidate: text-embedding-3-small); separate generative provider interface with configurable model. Start with one generative provider; no specific generative model is locked yet.
- Playwright for HTML-to-PDF and browser end-to-end testing; Vitest for unit/integration tests.
- Run backend integrations only on the server. Keep API keys in a local .env file outside source control, with a non-secret example config. Bind local access by default.

### Request flows

```mermaid
flowchart TD
  A[Paste job description] --> B[Persist application]
  B --> C[Embed job description]
  C --> D[pgvector retrieves relevant accomplishments]
  D --> E[Generate structured résumé revisions]
  E --> F[Validate and review changes]
  F --> G[Save finalized snapshot]
  G --> H[Render selected template and export PDF]
  B --> I[Enter application question]
  I --> J[Embed question]
  J --> K[pgvector retrieves approved answers]
  K --> L{User choice}
  L -->|Reuse| M[Display existing answer]
  L -->|Adapt or generate| N[Retrieve career context as needed]
  N --> O[Generate draft]
  O --> P[Review and approve]
  M --> P
  P --> Q[Save approved answer and reuse embedding]
```

Embedding generation and generative requests are separate billable operations. PostgreSQL vector comparisons, local PDF generation, and ordinary local reads/writes do not incur AI API charges. Re-embedding should occur only when the embedded source changes or the embedding model changes deliberately. Store model identity and vector dimensions; never compare incompatible embeddings. For the small personal dataset, start with exact similarity queries and only add an approximate vector index when measured performance warrants it.

### AI reliability and privacy

- Prompts enforce grounding in verified user-provided facts, never fabricate skills, outcomes or metrics, and report missing context.
- Structured responses are Zod-validated before applying them; enforce allowed operations and valid source identifiers independently of the model.
- Keep user review mandatory before finalization. Generated text can still be incorrect, so source attribution helps but is not a substitute for review.
- Send only necessary facts to external services; exclude phone, email, address and other unrelated personal data. Avoid transmitting confidential employer information.
- Store current result/draft, not every discarded generation. Preserve inputs and enable targeted retries. Ignore unrelated instructions within job descriptions or retrieved text.

## 6. Cost controls

All actual embedding and generation requests are tracked, including failures where usage is known. Display daily/monthly token counts, request counts and estimated cost by model/purpose. Default monthly budget is $10, configurable. Reserve estimated maximum request cost before dispatch, accounting for concurrent requests; after completion reconcile with provider-reported usage. Block new paid requests when the budget would be exceeded; free retrieval of already-known data and editing/export remain usable. Estimates do not guarantee that external provider billing will be identical; provider prices and fees must be updated and verified at implementation time. Keys are separate from ChatGPT subscription billing.

## 7. Persistence, privacy and backup

- Auto-save draft progress; persist finalized content and approved answers.
- Preserve historical snapshots on master résumé or career edits.
- Refresh vectors only for changed embedded content and invalidate/delete stale searchable embeddings when sources are deleted. Failed embedding updates must not return stale versions as current matches.
- Warn on duplicate company/role/description combinations without blocking legitimate reapplications.
- Local export and restore of the complete dataset, excluding secret API keys. Validate backup schema before restoring and require confirmation before overwriting current data. No external backup service required.

## 8. Implementation sequence

1. **Foundation:** scaffold app, Docker PostgreSQL/pgvector, Drizzle migrations, domain schema, master résumé and career CRUD, seed candidate data and user verification.
2. **Résumé tailoring:** AI abstractions, embedding/retrieval primitives, usage metering and budget checks before first paid call, strict output validation, diff/review, first template, PDF export.
3. **Answer bank:** question embeddings, approved-only retrieval, independent generation and reuse/adaptation, variants, standalone workflow.
4. **Application workspace:** persistent records, concurrent question/résumé processing, draft autosave, duplicate warnings and status transitions.
5. **Polish:** other two templates, live preview, usage dashboard, backup/restore, accessibility and end-to-end verification.

Write tests throughout. No unverified seed facts should be treated as authoritative until reviewed. Seed reference résumé supplied by user: https://www.tjbuchannan.com/assets/Terence_Buchannan_Resume.pdf (retrieve during implementation; actual file not included in this handoff).

## 9. Acceptance checks

- Create a job application, reopen it, warn on duplicate, and mark submitted manually.
- Tailor using real career sources; reject incomplete/invalid AI output and unsupported claims.
- Accept/reject/edit an individual revision and regenerate it independently without modifying the master résumé.
- Select among three layouts with no AI call and export a valid searchable one-page PDF; detect overflow.
- Enter several questions while résumé generation runs, with independent loading and error states.
- Retrieve paraphrased previous questions from pgvector, choose reuse with zero additional generation, adapt a prior answer, and preserve original.
- Standalone question answering succeeds without a job description.
- Unapproved or deleted content is not returned by semantic search; changed content gets refreshed embeddings.
- Career edits do not change historical finalized materials. Drafts survive reload; only failed operations need retry.
- Usage and budget reservations account for concurrent paid calls; secrets never reach client.
- Backup and restore round-trip preserves records and relationships.
- Relational and structured data validation, AI mocks, retrieval tests, persistence and browser/PDF flows pass.

## 10. Decisions left to implementation

Exact schema fields, specific generative model, similarity threshold and ranking evaluation, template typography, prompt format and API route names are implementation details not locked by the interview. Calibrate relevance on representative questions and avoid treating similarity as a probability. Use mocked providers for routine tests and opt-in live API tests. The architectural decisions are recorded in docs/adr/.
