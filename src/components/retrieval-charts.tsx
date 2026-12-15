"use client";

import { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/**
 * All figures on this page are measured from the live system:
 * - Benchmark: scripts/eval.ts harness (25 questions, vector_only vs hybrid).
 * - Latency: hybrid-mode means of RetrievalTraceSnapshot.latencyMs stages.
 * - Corpus: Neon Postgres `documents` / `chunks` tables (COUNT grouped by
 *   ticker · fiscal_year).
 */

/**
 * Per-category Recall@5, vector-only vs hybrid (answerable categories).
 * Both modes measure 1.0 across every category on the current corpus.
 */
const BENCHMARK_DATA = [
  { category: "Factual\nn = 7", vectorRecall: 1, hybridRecall: 1, vectorMrr: 1, hybridMrr: 1 },
  { category: "Table lookup\nn = 7", vectorRecall: 1, hybridRecall: 1, vectorMrr: 1, hybridMrr: 1 },
  { category: "Cross-section\nn = 6", vectorRecall: 1, hybridRecall: 1, vectorMrr: 1, hybridMrr: 1 },
];

/**
 * Instrumented latency stages (hybrid means across the 25 harness queries).
 * `totalRetrieval` = embedding + hybridSearch by construction (retrieval.ts);
 * prev/next neighbor fetch runs after the fused query and is excluded.
 */
const LATENCY_DATA = [
  { stage: "Query embedding", detail: "gemini-embedding-001", ms: 753 },
  { stage: "Fused SQL lookup", detail: "HNSW + GIN + RRF", ms: 535 },
  { stage: "Total retrieval", detail: "embedding + search", ms: 1288 },
];

/**
 * Real indexed corpus (Neon Postgres documents + chunk counts).
 */
const CORPUS_ROWS = [
  { ticker: "AAPL", company: "Apple Inc.", fy: 2025, chunks: 4 },
  { ticker: "AAPL", company: "Apple Inc.", fy: 2026, chunks: 43 },
  { ticker: "MSFT", company: "Microsoft Corp.", fy: 2025, chunks: 4 },
  { ticker: "MSFT", company: "Microsoft Corp.", fy: 2026, chunks: 60 },
  { ticker: "NVDA", company: "NVIDIA Corp.", fy: 2025, chunks: 4 },
  { ticker: "NVDA", company: "NVIDIA Corp.", fy: 2026, chunks: 16 },
];

const TOTAL_CHUNKS = CORPUS_ROWS.reduce((sum, r) => sum + r.chunks, 0);

interface ChartPalette {
  hybrid: string;
  vector: string;
  total: string;
  grid: string;
  axisLine: string;
  tick: string;
  tickAxis: string;
  label: string;
  tooltipBg: string;
  tooltipBorder: string;
  cursor: string;
}

const LIGHT_PALETTE: ChartPalette = {
  hybrid: "#2563eb",
  vector: "#94a3b8",
  total: "#059669",
  grid: "#e2e8f0",
  axisLine: "#e2e8f0",
  tick: "#475569",
  tickAxis: "#64748b",
  label: "#334155",
  tooltipBg: "#ffffff",
  tooltipBorder: "#e2e8f0",
  cursor: "rgba(37, 99, 235, 0.06)",
};

const DARK_PALETTE: ChartPalette = {
  hybrid: "#60a5fa",
  vector: "#64748b",
  total: "#34d399",
  grid: "#1e293b",
  axisLine: "#1e293b",
  tick: "#94a3b8",
  tickAxis: "#94a3b8",
  label: "#cbd5e1",
  tooltipBg: "#0f172a",
  tooltipBorder: "#334155",
  cursor: "rgba(96, 165, 250, 0.08)",
};

/**
 * Tracks the `.dark` class on <html> (same mechanism /workspace uses) so
 * Recharts SVG colors adapt to the landing page theme toggle.
 */
function subscribeToThemeClass(onStoreChange: () => void) {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getDarkSnapshot() {
  return document.documentElement.classList.contains("dark");
}

function getServerDarkSnapshot() {
  return false;
}

function useIsDark(): boolean {
  return useSyncExternalStore(
    subscribeToThemeClass,
    getDarkSnapshot,
    getServerDarkSnapshot
  );
}

function tooltipStyleFor(palette: ChartPalette) {
  return {
    backgroundColor: palette.tooltipBg,
    border: `1px solid ${palette.tooltipBorder}`,
    borderRadius: 8,
    fontSize: 12,
    fontFamily: "JetBrains Mono, monospace",
    boxShadow: "0 8px 24px rgba(15, 23, 42, 0.12)",
  } as const;
}

function PanelHeading({
  eyebrow,
  title,
  note,
}: {
  eyebrow: string;
  title: string;
  note?: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b px-5 py-3">
      <div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
          {eyebrow}
        </p>
        <h3 className="mt-1 font-heading text-base font-bold tracking-tight">{title}</h3>
      </div>
      {note && (
        <p className="font-mono text-[11px] text-muted-foreground">{note}</p>
      )}
    </div>
  );
}

export function RetrievalComparisonChart() {
  const palette = useIsDark() ? DARK_PALETTE : LIGHT_PALETTE;

  return (
    <figure className="overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md">
      <PanelHeading
        eyebrow="Chart A · Per-category recall"
        title="Recall@5 by query category"
        note="vector-only vs hybrid · scripts/eval.ts"
      />
      <div className="px-3 pt-4" role="img" aria-label="Grouped bar chart of Recall at 5 by query category (factual, table lookup, cross-section) comparing vector-only and hybrid RRF retrieval. Both modes score 100 percent Recall at 5 and 1.0000 MRR in every category on the current 131-chunk corpus.">
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={BENCHMARK_DATA} margin={{ top: 24, right: 16, bottom: 4, left: -8 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={palette.grid} strokeDasharray="3 3" />
            <XAxis
              dataKey="category"
              tick={{ fontSize: 10, fill: palette.tick, fontFamily: "JetBrains Mono, monospace" }}
              axisLine={{ stroke: palette.axisLine }}
              tickLine={false}
              interval={0}
            />
            <YAxis
              domain={[0, 1]}
              ticks={[0, 0.25, 0.5, 0.75, 1]}
              tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
              tick={{ fontSize: 10, fill: palette.tickAxis, fontFamily: "JetBrains Mono, monospace" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: palette.cursor }}
              contentStyle={tooltipStyleFor(palette)}
              formatter={(value, name, item) => {
                const payload = item?.payload as
                  | { vectorMrr?: number; hybridMrr?: number }
                  | undefined;
                const mrr = name === "Hybrid RRF" ? payload?.hybridMrr : payload?.vectorMrr;
                return [
                  `${Math.round(Number(value ?? 0) * 100)}% · MRR ${Number(mrr ?? 0).toFixed(4)}`,
                  name,
                ];
              }}
            />
            <Bar dataKey="vectorRecall" name="Vector-only" fill={palette.vector} radius={[4, 4, 0, 0]} maxBarSize={34}>
              <LabelList
                dataKey="vectorRecall"
                position="top"
                formatter={(v) => `${Math.round(Number(v ?? 0) * 100)}%`}
                style={{ fontSize: 11, fontWeight: 600, fill: palette.tickAxis, fontFamily: "JetBrains Mono, monospace" }}
              />
            </Bar>
            <Bar dataKey="hybridRecall" name="Hybrid RRF" fill={palette.hybrid} radius={[4, 4, 0, 0]} maxBarSize={34}>
              <LabelList
                dataKey="hybridRecall"
                position="top"
                formatter={(v) => `${Math.round(Number(v ?? 0) * 100)}%`}
                style={{ fontSize: 11, fontWeight: 700, fill: palette.hybrid, fontFamily: "JetBrains Mono, monospace" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="space-y-1 border-t px-5 py-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: palette.vector }} />
            Vector-only
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: palette.hybrid }} />
            Hybrid RRF (k = 60)
          </span>
          <span className="ml-auto tabular-nums">
            Overall (20 answerable): both modes 100% · MRR 1.0000
          </span>
        </div>
        <p>
          Measured on the current 131-chunk corpus: FY2025 filings hold 4 chunks each, so
          ticker + FY filters scope retrieval to ≤ 4 candidates and both modes saturate
          Recall@5. Retrieval-level refusal accuracy 0% (top-1 RRF 0.0164 exceeds the 0.014
          harness proxy threshold); production refusal is generation-grounded fail-closed.
        </p>
      </figcaption>
    </figure>
  );
}

export function LatencyBreakdownChart() {
  const palette = useIsDark() ? DARK_PALETTE : LIGHT_PALETTE;

  return (
    <figure className="overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md">
      <PanelHeading
        eyebrow="Chart B · Latency breakdown"
        title="Instrumented retrieval stages"
        note="hybrid means · ms per query"
      />
      <div className="px-3 pt-4" role="img" aria-label="Horizontal bar chart of measured retrieval stage latency: query embedding 753 milliseconds, fused SQL lookup (HNSW plus GIN plus RRF) 535 milliseconds, total retrieval 1,288 milliseconds.">
        <ResponsiveContainer width="100%" height={168}>
          <BarChart data={LATENCY_DATA} layout="vertical" margin={{ top: 0, right: 72, bottom: 0, left: 8 }} barCategoryGap="26%">
            <CartesianGrid horizontal={false} stroke={palette.grid} strokeDasharray="3 3" />
            <XAxis type="number" hide domain={[0, 1500]} />
            <YAxis
              type="category"
              dataKey="stage"
              width={132}
              tick={{ fontSize: 11, fill: palette.label, fontFamily: "JetBrains Mono, monospace" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: palette.cursor }}
              contentStyle={tooltipStyleFor(palette)}
              formatter={(value, _name, item) => [
                `${Number(value ?? 0).toLocaleString()} ms`,
                (item?.payload as { detail?: string } | undefined)?.detail ?? "stage",
              ]}
            />
            <Bar dataKey="ms" radius={[0, 4, 4, 0]} maxBarSize={22}>
              {LATENCY_DATA.map((entry) => (
                <Cell
                  key={entry.stage}
                  fill={entry.stage === "Total retrieval" ? palette.total : palette.hybrid}
                />
              ))}
              <LabelList
                dataKey="ms"
                position="right"
                formatter={(v) => `${Number(v ?? 0).toLocaleString()} ms`}
                style={{ fontSize: 11, fontWeight: 600, fill: palette.label, fontFamily: "JetBrains Mono, monospace" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="space-y-1 border-t px-5 py-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
        <p>
          Stages exactly as instrumented in <span className="text-foreground">RetrievalTraceSnapshot.latencyMs</span> —
          query embedding, then one fused SQL lookup (HNSW cosine + tsvector GIN + RRF).
        </p>
        <p>
          Prev/next neighbor fetch runs after the fused query and is excluded from
          totalRetrieval (retrieval.ts).
        </p>
      </figcaption>
    </figure>
  );
}

export function CorpusStats() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md">
      <PanelHeading
        eyebrow="Indexed corpus"
        title="SEC Form 10-K coverage"
        note="3 tickers · 6 filings · FY2025–FY2026"
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b bg-muted/30 text-left font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <th scope="col" className="px-5 py-2.5 font-semibold">Ticker</th>
              <th scope="col" className="px-5 py-2.5 font-semibold">Company</th>
              <th scope="col" className="px-5 py-2.5 text-right font-semibold">Fiscal year</th>
              <th scope="col" className="px-5 py-2.5 text-right font-semibold">Form</th>
              <th scope="col" className="px-5 py-2.5 text-right font-semibold">Chunks</th>
            </tr>
          </thead>
          <tbody>
            {CORPUS_ROWS.map((row) => (
              <tr key={`${row.ticker}-${row.fy}`} className="border-b transition-colors last:border-b-0 hover:bg-muted/30">
                <td className="px-5 py-2.5 font-mono text-[13px] font-bold tabular-nums">{row.ticker}</td>
                <td className="px-5 py-2.5 text-muted-foreground">{row.company}</td>
                <td className="px-5 py-2.5 text-right font-mono text-[13px] tabular-nums">FY{row.fy}</td>
                <td className="px-5 py-2.5 text-right font-mono text-[13px] tabular-nums">10-K</td>
                <td className="px-5 py-2.5 text-right font-mono text-[13px] font-medium tabular-nums">{row.chunks.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-muted/30 font-mono text-[12px] font-semibold">
              <td className="px-5 py-2.5" colSpan={4}>
                Total corpus
              </td>
              <td className="px-5 py-2.5 text-right tabular-nums">{TOTAL_CHUNKS.toLocaleString()} chunks</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="border-t px-5 py-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
        Counts queried live from Neon Postgres — chunks grouped by ticker · fiscal year
        (documents.chunk_count matches).
      </p>
    </div>
  );
}
