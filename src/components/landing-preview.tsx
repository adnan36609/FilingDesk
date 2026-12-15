"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, ShieldX } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Specimen data captured from live hybrid retrieval against the indexed
 * Neon Postgres corpus (FY2025 filings). Passages are verbatim chunk
 * substrings (header prefix trimmed, truncated with … where noted);
 * ranks, RRF scores, and latency are the retrieval trace from the run.
 */
interface SpecimenCitation {
  n: number;
  ticker: string;
  company: string;
  fiscalYear: number;
  itemSection: string;
  chunkIndex: number;
  passage: string;
  vectorRank: number;
  ftsRank: number | null;
  rrfScore: number;
}

type AnswerSegment =
  | { type: "text"; text: string }
  | { type: "cite"; n: number };

interface SpecimenQuery {
  id: string;
  tab: string;
  question: string;
  /** Real trace.latencyMs.totalRetrieval for this specimen run. */
  traceLatencyMs: number;
  answer: AnswerSegment[];
  citations: SpecimenCitation[];
}

const SPECIMEN_QUERIES: SpecimenQuery[] = [
  {
    id: "aapl",
    tab: "AAPL · Revenue",
    question: "What drove Apple's FY2025 revenue growth?",
    traceLatencyMs: 1921,
    answer: [
      { type: "text", text: "Total net sales reached $416,200 million in FY2025 versus $391,035 million in FY2024, driven by growth in Services and iPhone upgrades " },
      { type: "cite", n: 1 },
      { type: "text", text: ". Services net sales expanded to $109,150 million as gross margin improved to 46.8%, and operating income was $133,050 million " },
      { type: "cite", n: 2 },
      { type: "text", text: "." },
    ],
    citations: [
      {
        n: 1,
        ticker: "AAPL",
        company: "Apple Inc.",
        fiscalYear: 2025,
        itemSection: "ITEM 7. MD&A",
        chunkIndex: 2,
        passage:
          "Total net sales in fiscal 2025 reached $416,200 million compared to $391,035 million in fiscal 2024, driven by growth in Services and iPhone upgrades. Services net sales expanded to $109,150 million, supported by higher paid subscriptions and App Store activity. Gross margin improved to 46.8%…",
        vectorRank: 1,
        ftsRank: null,
        rrfScore: 0.016393,
      },
      {
        n: 2,
        ticker: "AAPL",
        company: "Apple Inc.",
        fiscalYear: 2025,
        itemSection: "ITEM 8. FINANCIAL STATEMENTS",
        chunkIndex: 3,
        passage:
          "Operating income for fiscal 2025 was $133,050 million, and net income reached $112,010 million. Cash, cash equivalents, and marketable securities totaled $156,960 million as of fiscal year-end.",
        vectorRank: 2,
        ftsRank: null,
        rrfScore: 0.016129,
      },
    ],
  },
  {
    id: "nvda",
    tab: "NVDA · Risks",
    question: "What are NVIDIA's primary disclosed risk factors?",
    traceLatencyMs: 1552,
    answer: [
      { type: "text", text: "NVIDIA discloses dependence on cloud-provider capex cycles, export controls on advanced GPUs, and third-party foundry capacity constraints " },
      { type: "cite", n: 1 },
      { type: "text", text: ". Its platform spans accelerated computing and AI workloads across Data Center and Compute & Networking segments " },
      { type: "cite", n: 2 },
      { type: "text", text: "." },
    ],
    citations: [
      {
        n: 1,
        ticker: "NVDA",
        company: "NVIDIA Corp.",
        fiscalYear: 2025,
        itemSection: "ITEM 1A. RISK FACTORS",
        chunkIndex: 1,
        passage:
          "Demand for accelerated computing hardware depends heavily on capital expenditure cycles from cloud service providers and enterprise customers. Export controls and evolving semiconductor regulations could restrict shipments of advanced GPUs to certain regions. Foundry capacity constraints…",
        vectorRank: 1,
        ftsRank: null,
        rrfScore: 0.016393,
      },
      {
        n: 2,
        ticker: "NVDA",
        company: "NVIDIA Corp.",
        fiscalYear: 2025,
        itemSection: "ITEM 1. BUSINESS",
        chunkIndex: 0,
        passage:
          "NVIDIA Corporation operates as a full-stack computing infrastructure company with data center-scale offerings. Its platforms serve accelerated computing, artificial intelligence workloads, graphics, robotics, and automotive systems across Data Center and Compute & Networking segments.",
        vectorRank: 2,
        ftsRank: null,
        rrfScore: 0.016129,
      },
    ],
  },
  {
    id: "msft",
    tab: "MSFT · Cloud",
    question: "How did Microsoft's Intelligent Cloud perform in FY2025?",
    traceLatencyMs: 1423,
    answer: [
      { type: "text", text: "Intelligent Cloud revenue grew to $106,260 million in FY2025, led by Azure and other cloud services, as total revenue rose 15% to $281,724 million " },
      { type: "cite", n: 1 },
      { type: "text", text: ". Net income was $101,832 million, with $64,550 million of capex directed primarily to AI and cloud data center infrastructure " },
      { type: "cite", n: 2 },
      { type: "text", text: "." },
    ],
    citations: [
      {
        n: 1,
        ticker: "MSFT",
        company: "Microsoft Corp.",
        fiscalYear: 2025,
        itemSection: "ITEM 7. MD&A",
        chunkIndex: 2,
        passage:
          "Total revenue for fiscal 2025 increased 15% to $281,724 million compared to $245,122 million in fiscal 2024. Intelligent Cloud revenue grew to $106,260 million led by Azure and other cloud services, while Productivity and Business Processes reached $120,810 million…",
        vectorRank: 1,
        ftsRank: null,
        rrfScore: 0.016393,
      },
      {
        n: 2,
        ticker: "MSFT",
        company: "Microsoft Corp.",
        fiscalYear: 2025,
        itemSection: "ITEM 8. FINANCIAL STATEMENTS",
        chunkIndex: 3,
        passage:
          "Net income for fiscal 2025 was $101,832 million, and capital expenditures reached $64,550 million primarily for AI and cloud data center infrastructure.",
        vectorRank: 2,
        ftsRank: null,
        rrfScore: 0.016129,
      },
    ],
  },
];

export function LandingPreview() {
  const [activeQueryId, setActiveQueryId] = useState(SPECIMEN_QUERIES[0].id);
  const [selectedCitationN, setSelectedCitationN] = useState(1);

  const activeQuery = useMemo(
    () => SPECIMEN_QUERIES.find((q) => q.id === activeQueryId) ?? SPECIMEN_QUERIES[0],
    [activeQueryId]
  );

  const selectedCitation = useMemo(
    () =>
      activeQuery.citations.find((c) => c.n === selectedCitationN) ??
      activeQuery.citations[0],
    [activeQuery, selectedCitationN]
  );

  const handleSelectQuery = (id: string) => {
    setActiveQueryId(id);
    setSelectedCitationN(1);
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md">
      {/* Panel header */}
      <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-2.5">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Live citation specimen
        </span>
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-primary">
          Hybrid RRF · k = 60
        </span>
      </div>

      {/* Query tabs */}
      <div role="tablist" aria-label="Sample 10-K queries" className="flex border-b">
        {SPECIMEN_QUERIES.map((q) => {
          const isActive = q.id === activeQueryId;
          return (
            <button
              key={q.id}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => handleSelectQuery(q.id)}
              className={cn(
                "flex-1 cursor-pointer border-r px-3 py-2.5 font-mono text-[11px] font-semibold tracking-wide transition-colors last:border-r-0",
                isActive
                  ? "bg-background text-primary shadow-[inset_0_-2px_0_0_var(--primary)]"
                  : "bg-muted/20 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
              )}
            >
              {q.tab}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 p-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeQuery.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="space-y-4"
          >
            {/* Question */}
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Analyst question
              </p>
              <p className="mt-1 text-sm font-medium leading-snug text-foreground">
                {activeQuery.question}
              </p>
            </div>

            {/* Grounded answer with clickable citations */}
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Grounded answer — click a citation
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground">
                {activeQuery.answer.map((segment, idx) => {
                  if (segment.type === "text") {
                    return <span key={idx}>{segment.text}</span>;
                  }
                  const isSelected = selectedCitationN === segment.n;
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedCitationN(segment.n)}
                      className={cn(
                        "mx-0.5 inline-flex h-5 min-w-5 cursor-pointer items-center justify-center rounded border px-1 align-baseline font-mono text-[11px] font-semibold transition-colors",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
                      )}
                      title="Inspect source passage"
                    >
                      {segment.n}
                    </button>
                  );
                })}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Selected citation / trace */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${activeQuery.id}-${selectedCitation.n}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            <div className="rounded-lg border border-primary/30 bg-primary/[0.03] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <BookOpen className="h-3.5 w-3.5 text-primary" />
                <span>
                  Source [{selectedCitation.n}] — {selectedCitation.ticker} FY{selectedCitation.fiscalYear} ·{" "}
                  {selectedCitation.itemSection}
                </span>
                <span className="ml-auto font-mono text-[11px] font-normal text-muted-foreground">
                  Chunk #{selectedCitation.chunkIndex}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {selectedCitation.passage}
              </p>
            </div>

            {/* Retrieval trace readout */}
            <dl className="mt-3 grid grid-cols-4 divide-x rounded-lg border bg-muted/20 text-center">
              <div className="px-2 py-2.5">
                <dt className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Vector rank
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                  #{selectedCitation.vectorRank}
                </dd>
              </div>
              <div className="px-2 py-2.5">
                <dt className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  FTS rank
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                  {selectedCitation.ftsRank ? `#${selectedCitation.ftsRank}` : "—"}
                </dd>
              </div>
              <div className="px-2 py-2.5">
                <dt className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  RRF score
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums text-primary">
                  {selectedCitation.rrfScore.toFixed(5)}
                </dd>
              </div>
              <div className="px-2 py-2.5">
                <dt className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Retrieval
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                  {activeQuery.traceLatencyMs.toLocaleString()} ms
                </dd>
              </div>
            </dl>
          </motion.div>
        </AnimatePresence>

        {/* Fail-closed footer note */}
        <p className="flex items-start gap-1.5 border-t pt-3 text-[11px] leading-relaxed text-muted-foreground">
          <ShieldX className="mt-px h-3.5 w-3.5 shrink-0 text-primary" />
          <span>
            Passages verbatim from indexed FY2025 chunks; ranks and RRF scores from live hybrid
            retrieval. Unsupported claims are refused fail-closed.
          </span>
        </p>
      </div>
    </div>
  );
}
