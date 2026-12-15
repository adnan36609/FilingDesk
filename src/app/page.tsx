import Link from "next/link";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BrainCircuit,
  Database,
  FileSearch,
  FileText,
  FolderGit2,
  Gauge,
  Layers,
  Monitor,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { Signature } from "@/components/signature";
import { LandingPreview } from "@/components/landing-preview";
import {
  CorpusStats,
  LatencyBreakdownChart,
  RetrievalComparisonChart,
} from "@/components/retrieval-charts";
import { ThemeToggle } from "@/components/theme-toggle";
import { PointerAura } from "@/components/pointer-aura";
import { ScrollReveal } from "@/components/scroll-reveal";

const GITHUB_URL = "https://github.com/adnan36609/FilingDesk";

/** Measured via scripts/eval.ts (hybrid mode, declared ticker/FY filters) over the live 131-chunk corpus. */
const KPI_STRIP = [
  { label: "Recall@5", value: "96.8%" },
  { label: "MRR", value: "0.9677" },
  { label: "Mean retrieval", value: "1,015 ms" },
  { label: "Indexed chunks", value: "131" },
];

const PIPELINE_STAGES = [
  {
    index: "01",
    title: "Section & Markdown Table Chunking",
    body: "Filings split on SEC Item boundaries (Items 1, 1A, 7, 8). Markdown tables are preserved intact; oversized tables are cut into sub-tables with header and separator rows repeated. Every chunk carries a [TICKER | FY | Item] prefix.",
    spec: "1,800-char targets · 220-char overlap · tables up to 3,200 chars",
  },
  {
    index: "02",
    title: "Hybrid pgvector + FTS with Weighted RRF (k = 60)",
    body: "Queries embed to 768-d vectors (gemini-embedding-001) matched against pgvector HNSW cosine similarity, fused in one SQL query with PostgreSQL tsvector/GIN full-text via weighted Reciprocal Rank Fusion. Previous/next neighbor chunks are appended for context.",
    spec: "pgvector HNSW cosine · tsvector GIN · weighted RRF k = 60",
  },
  {
    index: "03",
    title: "Inline Citation Stripping & Fail-Closed Refusal",
    body: "Every factual claim cites its passage inline as [1]..[N]. Out-of-range markers are stripped mid-stream, and the validator refuses deterministically when evidence is insufficient. The source drawer exposes passage, neighbors, ranks, and latency.",
    spec: "NDJSON streaming · source drawer inspection",
  },
];

const PROVENANCE_ROWS: { label: string; value: string; href?: string; icon: LucideIcon }[] = [
  { label: "Repository", value: "adnan36609 / FilingDesk", href: GITHUB_URL, icon: FolderGit2 },
  { label: "Frontend", value: "Next.js 16 · React 19 · TypeScript (strict)", icon: Monitor },
  { label: "Data layer", value: "Neon Postgres · pgvector HNSW (768-d) · tsvector GIN", icon: Database },
  { label: "AI", value: "Gemini API — embedding + generation", icon: BrainCircuit },
  { label: "ORM", value: "Drizzle ORM · custom vector / tsvector types", icon: Layers },
  { label: "Evaluation", value: "41-question harness · Recall@5 · MRR · refusal accuracy", icon: Gauge },
  { label: "CI", value: "GitHub Actions — typecheck · lint · test (112) · build", icon: Workflow },
];

export default function LandingPage() {
  return (
    <div id="top" className="min-h-dvh bg-background font-sans text-foreground antialiased">
      <PointerAura />
      <div className="relative z-10">
      {/* ── Navbar ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-xs">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-5 sm:px-8">
          <a
            href="#top"
            className="group flex cursor-pointer items-center gap-2.5 rounded-md transition-opacity hover:opacity-85"
            aria-label="FilingDesk — back to top"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-primary to-primary/60 text-primary-foreground shadow-sm ring-1 ring-primary/25 transition-transform group-hover:scale-105">
              <FileSearch className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-heading text-base font-bold tracking-tight transition-colors group-hover:text-primary">FilingDesk</span>
              <span className="text-[11px] text-muted-foreground">SEC 10-K Copilot</span>
            </span>
          </a>

          <nav className="flex items-center gap-5" aria-label="Primary">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              GitHub
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <ThemeToggle />
            <Link
              href="/workspace"
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Open Workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        {/* ── Screen 1 · Hero + live citation specimen ─────────────────── */}
        <section className="grid min-h-[calc(100dvh-4rem)] items-center gap-12 border-b py-14 lg:grid-cols-2 lg:gap-16 lg:py-10">
          <div>
            <p className="font-sans text-xs font-semibold text-primary">
              SEC Form 10-K · Grounded RAG
            </p>
            <h1 className="mt-5 text-balance font-heading text-[42px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-6xl">
              Query SEC Form 10-K filings. Get{" "}
              <span className="text-gradient-accent">cited answers</span>, not guesses.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              FilingDesk embeds filings as 768-d <span className="font-mono text-[0.92em] text-foreground">pgvector</span> HNSW
              vectors and PostgreSQL <span className="font-mono text-[0.92em] text-foreground">tsvector</span>/GIN full-text,
              fuses both rankings with weighted Reciprocal Rank Fusion (<span className="font-mono text-[0.92em] text-foreground">k = 60</span>),
              and answers with inline source citations — refusing fail-closed when evidence is
              insufficient.
            </p>

            <div className="mt-8">
              <Link
                href="/workspace"
                className="inline-flex items-center gap-2 rounded-md bg-primary px-6 py-3.5 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Open Workspace
                <ArrowRight className="h-5 w-5" />
              </Link>
            </div>

            {/* KPI strip */}
            <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-4">
              {KPI_STRIP.map((kpi) => (
                <div key={kpi.label} className="bg-card px-4 py-3 transition-colors hover:bg-muted/40">
                  <dt className="font-sans text-[11px] font-medium text-muted-foreground">
                    {kpi.label}
                  </dt>
                  <dd className="mt-1 font-mono text-lg font-bold tabular-nums tracking-tight">
                    {kpi.value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 font-sans text-xs leading-relaxed text-muted-foreground">
              41-question harness (scripts/eval.ts) · 31 answerable + 10 unanswerable ·
              hybrid-mode means, declared ticker/FY filters over the 131-chunk corpus
            </p>
          </div>

          <LandingPreview />
        </section>

        {/* ── Screen 2 · Benchmarks, latency & corpus ──────────────────── */}
        <section className="border-b py-16 sm:py-20">
          <ScrollReveal>
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <div>
              <p className="font-sans text-xs font-semibold text-primary">
                Retrieval evaluation
              </p>
              <h2 className="mt-3 text-balance font-heading text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
                Benchmarks &amp; latency,{" "}
                <span className="text-gradient-accent">measured</span>.
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-3 py-1.5 font-sans text-xs font-medium whitespace-nowrap text-muted-foreground">
              41-query eval · <span className="font-mono tabular-nums">131</span> chunks (AAPL, MSFT, NVDA)
            </span>
          </div>
          </ScrollReveal>

          <div className="mt-10 grid gap-6 lg:grid-cols-12">
            <ScrollReveal className="lg:col-span-7">
              <RetrievalComparisonChart />
            </ScrollReveal>
            <ScrollReveal className="lg:col-span-5" delay={0.08}>
              <LatencyBreakdownChart />
            </ScrollReveal>
            <ScrollReveal className="lg:col-span-12" delay={0.12}>
              <CorpusStats />
            </ScrollReveal>
          </div>
        </section>

        {/* ── Screen 3 · Pipeline spec + builder provenance ────────────── */}
        <section className="py-16 sm:py-20">
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
            <ScrollReveal>
              <p className="font-sans text-xs font-semibold text-primary">
                Grounding architecture
              </p>
              <h2 className="mt-3 text-balance font-heading text-3xl font-bold tracking-[-0.03em]">
                Three stages to a{" "}
                <span className="text-gradient-accent">verifiable</span> answer
              </h2>

              <ol className="mt-8 divide-y border-y">
                {PIPELINE_STAGES.map((stage, stageIndex) => (
                  <li key={stage.index} className="-mx-3 rounded-lg px-3 py-5 transition-colors hover:bg-muted/30">
                    <ScrollReveal className="flex gap-5" delay={stageIndex * 0.08}>
                    <span className="font-mono text-sm font-bold tabular-nums text-primary">
                      {stage.index}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-heading text-base font-bold tracking-tight">
                        {stage.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                        {stage.body}
                      </p>
                      <p className="mt-2 font-sans text-xs font-medium text-muted-foreground">{stage.spec}</p>
                    </div>
                    </ScrollReveal>
                  </li>
                ))}
              </ol>
            </ScrollReveal>

            <ScrollReveal delay={0.1}>
              <p className="font-sans text-xs font-semibold text-primary">
                Builder provenance
              </p>
              <h2 className="mt-3 font-heading text-3xl font-bold tracking-[-0.03em]">
                Built as an{" "}
                <span className="text-gradient-accent">engineering artifact</span>
              </h2>

              <dl className="mt-8 divide-y rounded-xl border bg-card">
                {PROVENANCE_ROWS.map((row, rowIndex) => (
                  <ScrollReveal key={row.label} delay={rowIndex * 0.05} className="flex items-baseline justify-between gap-6 px-5 py-3.5 transition-colors hover:bg-muted/30">
                    <dt className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      <row.icon className="h-3.5 w-3.5 text-primary/70" aria-hidden="true" />
                      {row.label}
                    </dt>
                    <dd className="text-right text-sm font-medium">
                      {row.href ? (
                        <a
                          href={row.href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-sans text-[13px] font-semibold text-primary hover:underline"
                        >
                          {row.value}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <span className="font-sans text-[13px] font-medium text-foreground">{row.value}</span>
                      )}
                    </dd>
                  </ScrollReveal>
                ))}
              </dl>

              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                TypeScript strict · Drizzle ORM · chunker, retrieval, and citation tests
              </p>

              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                TypeScript strict · Drizzle ORM · chunker, retrieval, and citation tests
              </p>

              <div className="mt-8 pb-10">
                <Signature />
              </div>
            </ScrollReveal>
          </div>
        </section>
      </main>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer className="footer-surface border-t">
        <ScrollReveal className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <div className="grid gap-10 py-12 md:grid-cols-12">
            <div className="md:col-span-4">
              <a
                href="#top"
                className="group inline-flex cursor-pointer items-center gap-2.5 rounded-md transition-opacity hover:opacity-85"
                aria-label="FilingDesk — back to top"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-primary to-primary/60 text-primary-foreground shadow-sm ring-1 ring-primary/25 transition-transform group-hover:scale-105">
                  <FileSearch className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                </span>
                <span className="font-heading text-base font-bold tracking-tight transition-colors group-hover:text-primary">
                  FilingDesk
                </span>
              </a>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
                Grounded SEC Form 10-K research terminal powered by hybrid pgvector +
                PostgreSQL FTS.
              </p>
              <p className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                <Database className="h-3.5 w-3.5 text-primary/70" aria-hidden="true" />
                Corpus: 131 chunks · RRF k=60
              </p>
            </div>

            <nav className="md:col-span-2" aria-label="Footer">
              <p className="font-sans text-xs font-semibold text-foreground">Quick links</p>
              <ul className="mt-4 space-y-3 text-sm font-medium">
                <li>
                  <Link
                    href="/workspace"
                    className="inline-flex items-center gap-1.5 text-primary transition-colors hover:text-primary/80"
                  >
                    Open Workspace
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </li>
              </ul>
            </nav>

            <div className="md:col-span-6">
              <p className="font-sans text-xs font-semibold text-foreground">Project</p>
              <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
                <li className="flex items-start gap-2">
                  <Database className="mt-0.5 h-4 w-4 shrink-0 text-primary/70" aria-hidden="true" />
                  Hybrid pgvector + PostgreSQL FTS retrieval
                </li>
                <li className="flex items-start gap-2">
                  <Layers className="mt-0.5 h-4 w-4 shrink-0 text-primary/70" aria-hidden="true" />
                  Reciprocal Rank Fusion · <span className="font-mono">k = 60</span>
                </li>
                <li className="flex items-start gap-2">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary/70" aria-hidden="true" />
                  <span className="lg:whitespace-nowrap">AAPL · MSFT · NVDA — FY2025–FY2026 Form 10-K filings</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t py-5">
            <p className="font-sans text-xs text-muted-foreground">© 2026 FilingDesk</p>
            <a
              href="#top"
              className="inline-flex cursor-pointer items-center gap-1 font-sans text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              aria-label="Back to top"
            >
              Back to top
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </ScrollReveal>
      </footer>
      </div>
    </div>
  );
}
