# System architecture

```mermaid
flowchart LR
  Browser[React + Vite + TypeScript] -->|HTTPS / bearer token| API[FastAPI]
  API --> Auth[Authentication and ownership]
  API --> Ingest[ZIP and public GitHub ingestion]
  Ingest --> Filter[Path, size, type, and secret filters]
  Filter --> Analyze[Python AST and file analysis]
  Analyze --> Evidence[Analysis and source references]
  Evidence --> Docs[Document templates / optional OpenAI API]
  Evidence --> Retrieve[Source retrieval / optional OpenAI response]
  API --> DB[(Supabase PostgreSQL or local SQLite)]
  API --> Export[Markdown / HTML / PDF]
```

The backend never runs uploaded source. A project record owns its analysis, document snapshots, chat history, and job records. Authentication resolves an expiring HMAC-signed token to a database user; project-scoped queries include that owner ID. Repository snippets are treated as untrusted evidence in LLM prompts. If the LLM provider is unavailable or unset, generated documents use deterministic source-derived templates and chat uses keyword-ranked snippets. That mode is returned to the UI.

Python is parsed with `ast`; common route decorators and import statements are extracted with source paths and line ranges. Other supported source extensions are included in file/language statistics and simple import extraction. Documentation health uses objective docstring and file-presence checks. Mermaid edges based only on directory grouping are explicitly labeled inferred.

SQLite is the local default. Supabase PostgreSQL is selected by a PostgreSQL `DATABASE_URL`. The initial deployment setup uses a single bounded API process; persistent job records are ready, but work executes in the request rather than a worker queue. Source previews and analysis are stored in the application database. For larger repos, move content to object storage and process with a durable queue before raising limits. Chroma/vector embeddings are not currently used; retrieval is lexical and source-backed.
