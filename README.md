# FilingDesk — 10-K Hybrid RRF Research Copilot

FilingDesk is a grounded financial research workstation for querying SEC Form 10-K filings using **hybrid retrieval** (`pgvector` HNSW cosine similarity + PostgreSQL `tsvector`/GIN full-text search fused via **weighted Reciprocal Rank Fusion**), **table-aware chunking**, **citation validation with refusal on insufficient evidence**, and **incremental NDJSON streaming** with source passage inspection and retrieval latency traces.

---

## Architecture & Key Capabilities

- **Hybrid Retrieval (`src/lib/retrieval.ts`)**: Generates 768-dimensional embeddings (`gemini-embedding-001`) and combines vector cosine similarity (`pgvector` HNSW index on `chunks(embedding)`, planner-dependent — see Vector Index Plan below) with PostgreSQL lexical full-text search (`tsvector` + GIN index, OR-combined over normalized query tokens from `src/lib/fts-query.ts`) using weighted Reciprocal Rank Fusion ($k = 60$, FTS term weighted `0.05×` — see Evaluation below). Supports optional `ticker` and `fiscalYear` filtering and fetches previous/next neighbor chunks for surrounding context.
- **Table-Aware Chunking (`src/lib/chunker.ts`)**: Splits filings along SEC `Item` headings while preserving Markdown tables (`| ... |`), prevents prose overlap from bleeding into table blocks, and splits oversized tables into sub-tables while repeating header and separator rows.
- **Citation Validation & Refusal on Insufficient Evidence (`src/lib/citations.ts`)**: Enforces inline numbered citations (`[1]..[N]`) and strips out-of-range citation markers both during streaming and in post-stream validation. When the retrieval evidence flag is absent, no valid citation survives validation, or the model itself reports insufficient evidence, the answer is replaced with a deterministic refusal. These are heuristic marker/evidence checks — they guarantee citation form and evidence presence, not semantic verification that each cited passage supports its claim.
- **Streaming & Observability Workstation (`src/app/workspace/page.tsx`, `src/components/`)**: Three-pane workstation with analyst thread history, ticker and fiscal-year filter controls, real-time NDJSON status/token/citation/done events, and a `SourceDrawer` displaying the cited passage, surrounding context chunks, and retrieval trace metrics. The public landing page lives at `src/app/page.tsx`.

---

## System Performance & Evaluation

FilingDesk includes an evaluation harness (`scripts/eval.ts`) across factual, table, cross-section, and unanswerable filing queries comparing `vector_only` against `hybrid` retrieval:

| Metric | Result |
| --- | --- |
| **Total N** | `41` queries (11 factual + 11 table + 9 cross-section + 10 unanswerable) |
| **Recall@5 (answerable)** | `96.8%` (30/31) — identical for `vector_only` and `hybrid` under declared ticker/fiscal-year filters, and also `96.8%` unfiltered cross-corpus |
| **MRR** | `0.9677` (declared filters); `0.9516` unfiltered cross-corpus — both modes |
| **Avg. Retrieval Latency** | `~1,015 ms` hybrid, declared filters (502 ms query embedding + 512 ms fused SQL search) |
| **Refusal Accuracy** | `0%` at the retrieval level (heuristic proxy: top-1 RRF exceeds the `0.014` threshold even on out-of-scope queries); in production, citation validation with refusal on insufficient evidence (see Limitations) |

### Vector-only vs. Hybrid Comparison

Declared ticker/fiscal-year filter scope (the production path), measured by `scripts/eval.ts`:

| Category | Vector-Only | Hybrid (weighted RRF) | N |
| --- | --- | --- | --- |
| Factual | 90.9% (10/11) | 90.9% (10/11) | 11 |
| Table | 100% (11/11) | 100% (11/11) | 11 |
| Cross-section | 100% (9/9) | 100% (9/9) | 9 |
| Unanswerable (retrieval refusal proxy) | 0% | 0% | 10 |
| **Overall (answerable)** | **96.8% · MRR 0.9677** | **96.8% · MRR 0.9677** | **31** |

These are **retrieval-level** results measured on the live 131-chunk corpus (AAPL/MSFT/NVDA, FY2025–FY2026) — they validate that the right chunks surface, not end-to-end LLM answer correctness. Every hit ranks #1; the single answerable miss (Q33, Microsoft total operating expenses) expects the phrase `153,196`, which is absent from the indexed MSFT FY2025 chunks. Category counts sum to the total sample size: 11 + 11 + 9 + 10 = **41**.

**Hybrid ties vector-only on this corpus — and is retained deliberately.** The corpus is small (FY2025 filings hold 4 chunks each), so declared filters saturate retrieval and leave little room for either ranker to differentiate. Hybrid is kept because the lexical signal catches exact figures, tickers, and acronyms that embeddings can miss (FTS ranks the top specimen chunks #1 after the OR-query fix in `src/lib/fts-query.ts`), gives the source drawer an independent FTS-rank trace, and provides a second ranking path as the corpus grows. Fusion is **weighted** RRF with the FTS term at `0.05×`, calibrated on this harness: at full weight (`1.0×`), unfiltered cross-corpus MRR collapsed to `0.4866` (Recall@5 `67.7%`) as near-duplicate FY2026 chunks outranked correct FY2025 chunks on keyword density; at `0.05×`, hybrid matches vector-only in both scopes (96.8% Recall@5; MRR `0.9516` unfiltered) while still flipping adjacent vector ranks when lexical evidence disagrees. The calibration rationale is documented in `src/lib/retrieval.ts`. Re-run with `npx tsx scripts/eval.ts` whenever the indexed corpus changes; figures vary with the corpus and embedding model.

### Vector Index Plan

The `pgvector` HNSW index on `chunks(embedding)` supports `ORDER BY embedding <=> ? LIMIT k` nearest-neighbor scans. However, the retrieval query in `src/lib/retrieval.ts` wraps the vector search in CTEs with a `ROW_NUMBER() OVER (ORDER BY embedding <=> ...)` window function and a `WHERE` filter on ticker/fiscalYear. On a small corpus the Postgres planner may choose a sequential scan over the filtered chunks rather than the HNSW index, because the window function can force materialization of the filtered set before ranking.

Verify the actual plan against your production corpus with:

```sql
EXPLAIN ANALYZE ...  -- run against the retrieval query shape in retrieval.ts
```

If Postgres does not select the HNSW index, consider flattening the CTE structure or raising `work_mem`, but do not overclaim index usage without measuring.

---

## Tech Stack

- **Application & UI**: Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict mode), Tailwind CSS v4, shadcn/ui, `lucide-react`, `react-markdown`, `remark-gfm`
- **Database & Retrieval**: Neon PostgreSQL, `pgvector` (`vector(768)` + HNSW), `tsvector` + GIN, Drizzle ORM
- **LLM & Embeddings**: Google Gen AI SDK (`@google/genai`) with NDJSON streaming over Node.js route handlers
- **Testing & CI**: Vitest, ESLint, TypeScript (`tsc --noEmit`), GitHub Actions

---

## Project Structure

```text
filingdesk/
├── .github/workflows/ci.yml   # CI pipeline: typecheck, lint, test, build
├── scripts/
│   ├── ingest.ts              # Filing ingestion & embedding pipeline
│   └── eval.ts                # Retrieval & grounding evaluation harness
├── src/
│   ├── app/
│   │   ├── page.tsx           # Landing page (hero, benchmarks, provenance)
│   │   ├── workspace/page.tsx # 3-pane analyst workstation client
│   │   └── api/
│   │       ├── chat/route.ts      # NDJSON streaming RAG + citation validation
│   │       ├── chats/route.ts     # Session-scoped thread CRUD
│   │       ├── documents/route.ts # Indexed filings metadata endpoint
│   │       └── session/route.ts   # Analyst / Demo session endpoint
│   ├── components/            # SidebarPane, ChatPane, SourceDrawer, UI primitives
│   ├── db/
│   │   ├── index.ts           # Drizzle + Neon database client
│   │   └── schema.ts          # users, documents, chunks, chats, messages
│   ├── lib/
│   │   ├── chunker.ts         # Section & table-aware chunker
│   │   ├── citations.ts       # Citation validator (refusal on insufficient evidence)
│   │   ├── fts-query.ts       # OR-based sanitized FTS query builder
│   │   ├── gemini.ts          # Gemini client & model constants
│   │   ├── retrieval.ts       # Hybrid pgvector + FTS + RRF retrieval
│   │   ├── rateLimit.ts       # Fixed-window per-IP rate limiter for write/chat endpoints
│   │   ├── session.ts         # HMAC-signed cookie session & analyst resolution
│   │   └── validation.ts      # Zod request-body schemas for API routes
│   └── types/rag.ts           # Shared stream & trace/citation types
├── .env.example
├── package.json
├── vercel.json
└── vitest.config.ts
```

---

## Local Development Setup

### 1. Clone and Install Dependencies

```bash
git clone <your-repo-url>
cd filingdesk
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and set your environment variables:

```bash
cp .env.example .env.local
```

```env
DATABASE_URL=postgresql://user:password@ep-example.us-east-2.aws.neon.tech/filingdesk?sslmode=require
GEMINI_API_KEY=your-gemini-api-key
```

### 3. Push Database Schema

Ensure `pgvector` is enabled on your PostgreSQL instance and push the Drizzle schema:

```bash
npx drizzle-kit push
```

### 4. Start the Development or Production Server

```bash
npm run dev
```

Or build and run the production bundle locally:

```bash
npm run build
npm run start
```

Open `http://localhost:3000` in your browser.

---

## Ingestion & Evaluation Workflow

Ingest filings into PostgreSQL (`documents` and `chunks` with embeddings and generated `tsvector` search vectors):

```bash
npx tsx scripts/ingest.ts
```

Run the retrieval evaluation harness to verify Recall@5, MRR, refusal behavior, and latency:

```bash
npx tsx scripts/eval.ts
```

---

## Session & Thread Scoping

- Session state is managed via an `HttpOnly`, `SameSite=Lax` cookie (`filingdesk_analyst_id`) resolved on the server in `src/lib/session.ts` and exposed through `/api/session`. The cookie value is HMAC-SHA256 signed (`userId.signature`) using `SESSION_SECRET`; unsigned or tampered cookie values are rejected cleanly and fall back to the seeded Demo Analyst profile. `SESSION_SECRET` is required in production; in non-production a local dev secret is used only when `SESSION_SECRET` is unset.
- **No profile takeover**: analyst mode (`POST /api/session` with `mode=analyst`) always provisions a **fresh** user profile. An existing account is never reused or switched into solely because an email matches, so an analyst cannot hijack another user's account by supplying their email.
- Chat threads (`chats`) and messages (`messages`) are scoped to the active session user's `userId`, while preserving one-click access to the seeded **Demo Analyst** profile.

## Input Validation & Rate Limiting

- All JSON request bodies on write/chat endpoints are validated with `zod` schemas (`src/lib/validation.ts`): bounded query length (max 2,000 chars), tickers restricted to 1–5 uppercase letters, fiscal years bounded to 1900–2100, UUID chat ids, and required analyst name in analyst mode. Invalid bodies return `400` with field-level details instead of raw casts or 500s.
- A lightweight fixed-window per-client-IP rate limiter (`src/lib/rateLimit.ts`) guards write/chat endpoints (`POST /api/chat`, `POST /api/chats`, `DELETE /api/chats`, `POST /api/session`) at 20 requests per minute per IP, returning `429` with a `Retry-After` header to protect Gemini and Neon usage during public testing. Limiter state is in-memory and per serverless instance, not shared across functions.

---

## Known Scope & Limitations

- **Environment**: requires a Neon Postgres instance with `pgvector` enabled (`DATABASE_URL`) and a Google Gemini API key (`GEMINI_API_KEY`). The app fails fast if either is missing at runtime.
- **Session cookie secret**: `SESSION_SECRET` is required in production; without it the app refuses to sign session cookies (fail-closed). In development a local dev fallback is used only when the variable is unset.
- **Rate limiting**: the limiter is in-memory per serverless instance. On platforms like Vercel where functions run across many instances, limits are per-instance, not globally shared.
- **Evaluation**: `scripts/eval.ts` measures retrieval quality (chunk ranking and a heuristic low-score refusal proxy) against the live indexed corpus with live Gemini embedding calls. It does not grade end-to-end LLM answers, and results vary with the indexed corpus.
- **Refusal behavior**: production refusal is citation validation with refusal on insufficient evidence — out-of-range citation markers are stripped, and the answer is replaced with a refusal when the retrieval evidence flag is absent, no valid citation survives, or the model reports insufficient evidence. This is a heuristic marker/evidence check, not semantic verification, and the retrieval-level refusal proxy in `scripts/eval.ts` measures `0%` (top-1 RRF exceeds its `0.014` threshold on out-of-scope queries), so no numeric refusal-accuracy claim is made from the harness.
- **Tests**: the vitest suite mocks the database and external services; no real Neon or Gemini calls are made during `npm test`.

## Deployment (Vercel + Neon)

1. Create a **Neon Postgres** project, enable the `vector` extension (`CREATE EXTENSION IF NOT EXISTS vector;`), and run `npx drizzle-kit push` against `DATABASE_URL`.
2. Ingest your 10-K filings (`npx tsx scripts/ingest.ts`) and verify with `npx tsx scripts/eval.ts`.
3. Import the repository into **Vercel** (`vercel.json` is included for Next.js builds and `/api/chat` streaming function duration).
4. Configure `DATABASE_URL` and `GEMINI_API_KEY` in **Vercel Project Settings -> Environment Variables** and deploy.

---

## Quality Gates & CI/CD

The GitHub Actions workflow in `.github/workflows/ci.yml` runs on pushes and pull requests to `main`:

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```