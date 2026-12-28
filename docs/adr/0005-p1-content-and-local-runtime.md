# P1 content versioning and local runtime

Status: implemented technical defaults, 2026-12-27. These defaults implement the specification without claiming owner verification of imported facts.

Next.js runs on the Windows host, with a loopback-only PostgreSQL/pgvector Compose service. Node 24 and npm are selected; installed dependencies and exact versions are recorded in the lockfile. Current setup guidance was checked against [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [Drizzle PostgreSQL guidance](https://orm.drizzle.team/docs/get-started-postgresql), and the [pgvector distribution](https://github.com/pgvector/pgvector). Docker was unavailable during implementation, so relational tests use isolated native PostgreSQL 15; vector readiness is a separate explicit check.

Career facts use stable source identities, immutable factual content versions, and separate mutable current-version verification/sharing metadata. Any fact edit resets verification and sharing. Metadata actions increment the same optimistic revision guard, so a stale verification cannot authorize changed text. Current-source deletion is logical; referenced parent sources require reassignment/deletion of active child accomplishments. Historical versions/snapshots cannot be updated or deleted through ordinary SQL writes; migration triggers enforce that boundary.

The master résumé is one independently stored structured document, manually editable in P1. Stable UUIDs identify sections/items/bullets; ordering is a sequence, not identity. Custom sections are manually editable and carry no future AI permission. Immutable snapshots copy text and evidence rather than resolving live source records.

Candidate staging is transactional and idempotent by document/key, defaults every source to unverified/local-only, and stages master content only if it is untouched and blank. No unprovided career experience is inferred. Import provenance stays local and is not part of external-context selection.

Consequences: history occupies additional local storage; deletion is not a privacy-erasure operation; edits deliberately require renewed verification/sharing. Application/submission, approved-answer, AI reservation and backup physical schemas remain with their feature phases. Their future migrations must preserve these stable identities and immutable historical text. P1 does not implement autosave, external calls, PDF rendering or restore.
