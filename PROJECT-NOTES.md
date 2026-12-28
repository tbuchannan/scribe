# Scribe — agreed project decisions

## Round 1: scope (confirmed)

- Single-user, locally running application with local PostgreSQL and external AI APIs.
- MVP: résumé tailoring and PDF export, application question generation and reuse, career knowledge base.
- No automatic application submission, web scraping, browser extensions, or full job pipeline tracker for the MVP.
- Persist each Application's company, position, job description, creation date, finalized résumé in structured JSON when available, and associated questions and approved answers.
- Render PDFs on demand rather than retaining PDF files in the database.

## Round 2: career knowledge base (confirmed)

- Maintain one master résumé; application-specific changes never mutate it.
- Maintain structured career context beyond the résumé, including roles, projects, skills, challenges, decisions, outcomes, and behavioral stories.
- Provide a UI to add, edit, and remove career context.
- Generative AI must not invent experience, metrics, skills, or achievements; flag missing information.

## Round 3: résumé tailoring (confirmed)

- AI may rewrite, replace, and reorder experience bullets; reorder/select skills; reorder projects and rewrite descriptions.
- Employment titles and dates, education, contact information, and résumé layout are read-only to AI tailoring.
- Preserve one-page output; validate layout at export.
- Review changes individually with accept/reject/edit and accept-all options.
- Retrieve relevant accomplishments through semantic search using a shared embedding infrastructure.
- Regenerate individual bullets without regenerating entire résumé.

## Round 4: application questions and answers (confirmed)

- Independent processing/loading states for multiple questions.
- Show up to three relevant previous approved answers before generation; user chooses reuse, adapt, or generate new.
- Optional length, sentence count, tone, and job-description context constraints.
- Save modified approved answers as separate records; preserve original and associate each approved variant with the relevant application when applicable.
- Support standalone question searching and generation without an Application or job description.

## Round 5: UI and workflow (confirmed)

- Five primary sections: Dashboard, Applications, Master Résumé, Career Knowledge Base, Answer Bank.
- Application workspace supports concurrent résumé tailoring and question processing on one page.
- Auto-save unfinished applications and unapproved drafts; do not include unapproved answers in semantic search.
- Support multiple résumé layouts rather than a single fixed layout.
- Round 5 template decision confirmed: three predefined layouts (classic, modern, compact), selector with live preview, switch without LLM calls, rendering per template, save template with finalized résumé. No drag-and-drop template builder in MVP.

## Round 6: technical architecture (confirmed)

- Abstract generative AI provider behind an application interface; keep embedding model consistent or deliberately re-embed.
- Log model/provider, token counts, estimated cost, latency, purpose, and results. Display daily/monthly totals.
- Configurable monthly AI budget, initially $10; enforce with usage estimates and concurrent-request reservations. Actual provider charges may vary.
- Automated coverage for career/résumé validation, semantic retrieval, AI response parsing, persistence, PDF rendering, and critical end-to-end workflows; mocked AI calls by default, real API integration tests optional.
- Q21 confirmed: Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod, local PostgreSQL with pgvector, Drizzle ORM, OpenAI embeddings, Playwright for PDF/E2E, Docker Compose, Vitest.

## Round 7: AI generation and retrieval (confirmed)

- Settings page supports configurable default generative model; changes do not affect embeddings.
- Tailoring sends master résumé, full job description, instructions, and relevant accomplishments; initial configurable retrieval limit five.
- Flag unsupported requirements and missing career context.
- Preserve inputs on request failures; retry only failed operations.
- Retain current draft and finalized content, not every rejected generation; independently retain API usage metadata.

## Round 8: data lifecycle (confirmed)

- Warn on potential duplicate applications and allow independent roles at the same company.
- Changes to career information do not mutate historical finalized résumés or approved answers.
- Refresh embeddings when embedded content changes; delete searchable embeddings when source records are removed; do not re-embed unchanged content.
- Provide complete local data backup and restore.
- Exclude unnecessary personal information from AI requests.
- Application statuses: Draft, Submitted (manual), Archived.

## Round 9: implementation and name (confirmed)

- Seed the master résumé and career context from the user's current résumé and known Hypergiant, Blockchain.com, and App Academy experience; user verifies the data.
- Keep API keys in a local server-only .env file, outside source control.
- Generated résumé bullets reference the supporting accomplishment or original résumé bullet in the review UI, not the PDF.
- Develop in stages: foundation, résumé tailoring, answer bank, application workspace, polish; budget controls before paid calls, tests throughout.
- Project name: Scribe.
