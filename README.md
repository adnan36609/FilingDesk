# FilingDesk — 10-K Hybrid RRF Research Copilot

FilingDesk is a grounded financial research workstation for querying SEC Form 10-K filings using **hybrid retrieval** (`pgvector` HNSW cosine similarity + PostgreSQL `tsvector`/GIN full-text search fused via **Reciprocal Rank Fusion**), **table-aware chunking**, **fail-closed citation validation**, and **incremental NDJSON streaming** with source passage inspection and retrieval latency traces.

---

## Architecture & Key Capabilities

- **Hybrid Retrieval (`src/lib/retrieval.ts`)**: Generates 768-dimensional embeddings (`gemini-embedding-001`) and combines vector cosine similarity (`pgvector` HNSW index) with PostgreSQL lexical full-text search (`tsvector` + GIN index) using Reciprocal Rank Fusion ($k = 60$). Supports optional `ticker` and `fiscalYear` filtering and fetches previous/next neighbor chunks for surrounding context.
- **Table-Aware Chunking (`src/lib/chunker.ts`)**: Splits filings along SEC `Item` headings while preserving Markdown tables (`| ... |`), prevents prose overlap from bleeding into table blocks, and splits oversized tables into sub-tables while repeating header and separator rows.
- **Fail-Closed Grounding (`src/lib/citations.ts`)**: Enforces inline numbered citations (`[1]..[N]`), strips out-of-range citation markers both during streaming and in post-stream validation, and returns a deterministic refusal when supporting evidence is absent or insufficient.
- **Streaming & Observability Workstation (`src/app/page.tsx`, `src/components/`)**: Three-pane workstation with analyst thread history, ticker and fiscal-year filter controls, real-time NDJSON status/token/citation/done events, and a `SourceDrawer` displaying the cited passage, surrounding context chunks, and retrieval trace metrics.

---

## System Performance & Evaluation

FilingDesk includes an evaluation harness (`scripts/eval.ts`) across factual, table, cross-section, and unanswerable filing queries comparing `vector_only` against `hybrid` retrieval:

| Metric | Hybrid Retrieval Result |
| --- | --- |
| **Recall@5** | `100%` |
| **MRR** | `1.0000` |
| **Avg. Retrieval Latency** | `~839 ms` |
| **Grounding Policy** | Fail-closed citations + low-score/unanswerable refusal |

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
│   │   ├── page.tsx           # 3-pane analyst workstation client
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
│   │   ├── citations.ts       # Fail-closed citation validator
│   │   ├── gemini.ts          # Gemini client & model constants
│   │   ├── retrieval.ts       # Hybrid pgvector + FTS + RRF retrieval
│   │   └── session.ts         # Cookie-backed session & analyst resolution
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

- Session state is managed via an `HttpOnly`, `SameSite=Lax` cookie (`filingdesk_analyst_id`) resolved on the server in `src/lib/session.ts` and exposed through `/api/session`.
- Chat threads (`chats`) and messages (`messages`) are scoped to the active session user's `userId`, while preserving one-click access to the seeded **Demo Analyst** profile.

---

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