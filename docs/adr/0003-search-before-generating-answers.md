# Retrieve approved answers before generating new ones

Embed each new application question and compare it against stored approved-question embeddings in pgvector. Present relevant previous answers to the user before invoking a generative model, allowing direct reuse, adaptation, or a new answer. The search and generation providers are separate; reuse the query embedding when saving an approved answer, and exclude unapproved drafts from answer retrieval.
