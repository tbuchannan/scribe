# P3 Metered AI and retrieval foundation

Owner authorization: start P3; use OpenAI and select a low-cost model from current official documentation. No live calls are required.

Goal: a server-only, durable admission gateway for every paid embedding/generation attempt, plus freshness-safe exact retrieval. P4/P5 own tailoring and answer generation workflows.

## Decisions

- Default generation: `gpt-6-luna`; embeddings: `text-embedding-3-small`, 1536 dimensions. Only explicitly priced models are accepted. Live requests require a local key, `AI_ENABLED=true`, and the saved enabled setting. Default budget $10/month, UTC calendar months.
- Integer USD micro-units, rounded upward per attempt. Price snapshot stored with each attempt. Conservative UTF-8 byte token bound plus generation framing allowance, bounded output, Standard service only, no tools/retries/background requests. Reserve the maximum input/cache-write rate, ignoring cache discounts.
- Persist caller operation UUID before dispatch. An operation ID may dispatch once. Retry requires a new explicit operation ID and a new reservation. Unknown usage retains its full reservation; restart never replays. All outstanding reservations carry into new-month admission.
- Exact preprocessing v1: CRLF/CR to LF, trim outer whitespace; no semantic normalization. Identity includes exact processed text, model, dimensions and preprocessing. Pending/failed refresh cannot return an older text as current. Historical approvals retain their own question text.
- Career embedding payload includes only selected descriptive fields from currently verified/shareable, undeleted sources. Question text requires explicit external-sharing confirmation. No master contact fields or automatic background imports are sent.
- pgvector exact cosine search, compatible current embeddings only; no arbitrary production cutoff. Semantic answer results stay disabled until a reviewed evaluation establishes a cutoff. Manual approved-only text search remains available.

## Tasks

- [x] 1. Durable settings/attempt schema, pricing/bounds, concurrent admission and settlement/recovery tests.
- [x] 2. Server-only OpenAI adapter and gateway, fake-provider tests for known/unknown usage, cancellation and malformed output.
- [ ] 3. Exact-text embedding cache and eligibility-safe corpus search, refresh/race/model tests and retrieval evaluation fixtures. Implementation and relational tests are present; pgvector-backed ranking verification and reviewed relevance evaluation remain open.
- [x] 4. Settings/usage and explicit embedding endpoints/UI; verification, documentation and fresh review. Review fixes have regression coverage. Full phase acceptance remains gated on task 3.

## Review focus

Concurrent last-budget admission; uncertain dispatch/crash/retry; month rollover with holds; settings lowered during requests; malformed success with known usage; source permission revoked or text edited/deleted mid-flight; immutable approved question text; incompatible/partially migrated vectors; no raw payloads/secrets in ledger or errors; provider-disabled manual flows.

Sources checked 2026-12-28: [pricing](https://developers.openai.com/api/docs/pricing), [generation model](https://developers.openai.com/api/docs/models/gpt-6-luna), [embedding model](https://developers.openai.com/api/docs/models/text-embedding-3-small), [embedding API limits](https://developers.openai.com/api/reference/resources/embeddings/methods/create), [Responses API](https://developers.openai.com/api/docs/guides/text). Generation Standard input $0.10/cache-write $0.125/output $0.50 per million; embedding input $0.02 per million. These are estimates, not a guarantee of external billing.
