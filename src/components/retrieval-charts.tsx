"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Building2, CalendarDays, FileText, Hash, Landmark, Layers } from "lucide-react";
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
 * - Benchmark: scripts/eval.ts harness (41 questions, vector_only vs hybrid),
 *   declared ticker/FY filter scope.
 * - Latency: hybrid-mode means of RetrievalTraceSnapshot.latencyMs stages.
 * - Corpus: Neon Postgres `documents` / `chunks` tables (COUNT grouped by
 *   ticker · fiscal_year).
 */

/**
 * Per-category Recall@5, vector-only vs hybrid (answerable categories,
 * declared-filter scope). Identical in both modes: factual 10/11, table
 * 11/11, cross-section 9/9 — every hit ranks #1.
 */
const BENCHMARK_DATA = [
  { category: "Factual\nn = 11", vectorRecall: 0.9091, hybridRecall: 0.9091, vectorMrr: 0.9091, hybridMrr: 0.9091 },
  { category: "Table lookup\nn = 11", vectorRecall: 1, hybridRecall: 1, vectorMrr: 1, hybridMrr: 1 },
  { category: "Cross-section\nn = 9", vectorRecall: 1, hybridRecall: 1, vectorMrr: 1, hybridMrr: 1 },
];

/**
 * Instrumented latency stages (hybrid filtered-scope means across the 41
 * harness queries). `totalRetrieval` = embedding + hybridSearch by
 * construction (retrieval.ts); prev/next neighbor fetch runs after the
 * fused query and is excluded.
 */
const LATENCY_DATA = [
  { stage: "Query embedding", detail: "gemini-embedding-001", ms: 502 },
  { stage: "Fused SQL lookup", detail: "HNSW + GIN + RRF", ms: 512 },
  { stage: "Total retrieval", detail: "embedding + search", ms: 1015 },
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

const SANS_FONT = "Inter, ui-sans-serif, system-ui, sans-serif";
const MONO_FONT = "JetBrains Mono, monospace";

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

function tooltipShellStyle(palette: ChartPalette): CSSProperties {
  return {
    backgroundColor: palette.tooltipBg,
    border: `1px solid ${palette.tooltipBorder}`,
    borderRadius: 10,
    padding: "10px 12px",
    boxShadow: "0 10px 28px rgba(15, 23, 42, 0.16)",
    fontFamily: SANS_FONT,
    minWidth: 190,
  };
}

interface ChartTooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
}

function BenchmarkTooltip({
  active,
  payload,
  label,
  palette,
}: {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string;
  palette: ChartPalette;
}) {
  if (!active || !payload?.length) return null;
  const data = payload[0]?.payload;
  const title = String(label ?? "").replace("\n", " · ");

  return (
    <div style={tooltipShellStyle(palette)}>
      <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: palette.label }}>{title}</p>
      <div style={{ marginTop: 6, display: "grid", gap: 4 }}>
        {payload.map((entry) => {
          const isHybrid = entry.name === "Hybrid RRF";
          const mrr = Number((isHybrid ? data?.hybridMrr : data?.vectorMrr) ?? 0);
          return (
            <div key={String(entry.name)} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 3,
                  backgroundColor: entry.color ?? (isHybrid ? palette.hybrid : palette.vector),
                }}
              />
              <span style={{ color: palette.label }}>{entry.name}</span>
              <span
                style={{
                  marginLeft: "auto",
                  fontFamily: MONO_FONT,
                  fontWeight: 700,
                  color: isHybrid ? palette.hybrid : palette.label,
                }}
              >
                {Math.round(Number(entry.value ?? 0) * 100)}%
              </span>
              <span style={{ fontFamily: MONO_FONT, fontSize: 11, color: palette.tickAxis }}>
                MRR {mrr.toFixed(4)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LatencyTooltip({
  active,
  payload,
  palette,
}: {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  palette: ChartPalette;
}) {
  if (!active || !payload?.length) return null;
  const entry = payload[0];
  const data = entry?.payload;
  const isTotal = String(data?.stage ?? "") === "Total retrieval";

  return (
    <div style={tooltipShellStyle(palette)}>
      <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: palette.label }}>
        {String(data?.stage ?? entry?.name ?? "Stage")}
      </p>
      <p style={{ margin: "2px 0 0", fontFamily: MONO_FONT, fontSize: 11, color: palette.tickAxis }}>
        {String(data?.detail ?? "")}
      </p>
      <p
        style={{
          margin: "6px 0 0",
          fontFamily: MONO_FONT,
          fontSize: 13,
          fontWeight: 700,
          color: isTotal ? palette.total : palette.hybrid,
        }}
      >
        {Number(entry?.value ?? 0).toLocaleString()} ms
      </p>
    </div>
  );
}

function ChartGradients({ palette, idPrefix }: { palette: ChartPalette; idPrefix: string }) {
  return (
    <defs>
      <linearGradient id={`${idPrefix}-vector`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={palette.vector} stopOpacity={1} />
        <stop offset="100%" stopColor={palette.vector} stopOpacity={0.6} />
      </linearGradient>
      <linearGradient id={`${idPrefix}-hybrid`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={palette.hybrid} stopOpacity={1} />
        <stop offset="100%" stopColor={palette.hybrid} stopOpacity={0.68} />
      </linearGradient>
      <linearGradient id={`${idPrefix}-total`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={palette.total} stopOpacity={1} />
        <stop offset="100%" stopColor={palette.total} stopOpacity={0.68} />
      </linearGradient>
    </defs>
  );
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
        <p className="font-sans text-xs font-semibold text-primary">
          {eyebrow}
        </p>
        <h3 className="mt-1 font-heading text-base font-bold tracking-tight">{title}</h3>
      </div>
      {note && (
        <p className="font-sans text-xs text-muted-foreground">{note}</p>
      )}
    </div>
  );
}

export function RetrievalComparisonChart() {
  const palette = useIsDark() ? DARK_PALETTE : LIGHT_PALETTE;

  return (
    <figure className="overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md">
      <PanelHeading
        eyebrow="Retrieval accuracy"
        title="Recall@5 by query category"
        note="vector-only vs hybrid · scripts/eval.ts"
      />
      <div className="px-3 pt-4" role="img" aria-label="Grouped bar chart of Recall at 5 by query category (factual, table lookup, cross-section) comparing vector-only and hybrid RRF retrieval. Both modes score 90.9 percent on factual and 100 percent on table lookup and cross-section, with overall MRR 0.9677 on the current 131-chunk corpus under declared ticker and fiscal-year filters.">
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={BENCHMARK_DATA} margin={{ top: 24, right: 16, bottom: 4, left: -8 }} barCategoryGap="28%">
            <ChartGradients palette={palette} idPrefix="recall" />
            <CartesianGrid vertical={false} stroke={palette.grid} strokeOpacity={0.65} strokeDasharray="3 3" />
            <XAxis
              dataKey="category"
              tick={{ fontSize: 11, fill: palette.tick, fontFamily: SANS_FONT, fontWeight: 500 }}
              axisLine={{ stroke: palette.axisLine }}
              tickLine={false}
              interval={0}
            />
            <YAxis
              domain={[0, 1]}
              ticks={[0, 0.25, 0.5, 0.75, 1]}
              tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
              tick={{ fontSize: 10, fill: palette.tickAxis, fontFamily: MONO_FONT }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: palette.cursor }}
              content={<BenchmarkTooltip palette={palette} />}
            />
            <Bar dataKey="vectorRecall" name="Vector-only" fill="url(#recall-vector)" radius={[6, 6, 0, 0]} maxBarSize={34}>
              <LabelList
                dataKey="vectorRecall"
                position="top"
                formatter={(v) => `${Math.round(Number(v ?? 0) * 100)}%`}
                style={{ fontSize: 11, fontWeight: 600, fill: palette.tickAxis, fontFamily: MONO_FONT }}
              />
            </Bar>
            <Bar dataKey="hybridRecall" name="Hybrid RRF" fill="url(#recall-hybrid)" radius={[6, 6, 0, 0]} maxBarSize={34}>
              <LabelList
                dataKey="hybridRecall"
                position="top"
                formatter={(v) => `${Math.round(Number(v ?? 0) * 100)}%`}
                style={{ fontSize: 11, fontWeight: 700, fill: palette.hybrid, fontFamily: MONO_FONT }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="space-y-1.5 border-t px-5 py-3 font-sans text-xs leading-relaxed text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-medium text-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: palette.vector }} />
            Vector-only
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: palette.hybrid }} />
            Hybrid RRF (<span className="font-mono">k = 60</span>)
          </span>
          <span className="ml-auto">
            Overall (31 answerable): both modes{" "}
            <span className="font-mono tabular-nums">96.8%</span> · MRR{" "}
            <span className="font-mono tabular-nums">0.9677</span>
          </span>
        </div>
        <p>
          Measured on the current 131-chunk corpus with declared ticker + FY filters (the
          production path): 30 of 31 answerable queries hit in top-5 in both modes — every hit
          ranks #1. The one miss (Q33) expects a phrase absent from the indexed MSFT FY2025
          chunks. Unfiltered cross-corpus (no ticker/FY scope): both modes also{" "}
          <span className="font-mono tabular-nums">96.8%</span> Recall@5, MRR{" "}
          <span className="font-mono tabular-nums">0.9516</span>. Fusion is weighted RRF (vector{" "}
          <span className="font-mono tabular-nums">1.0×</span>, FTS{" "}
          <span className="font-mono tabular-nums">0.05×</span>) — full-weight FTS degraded
          unfiltered MRR to <span className="font-mono tabular-nums">0.4866</span> as
          near-duplicate FY2026 chunks outranked correct FY2025 chunks on keyword density.
          Retrieval-level refusal accuracy <span className="font-mono tabular-nums">0%</span>:
          top-1 RRF on out-of-scope queries exceeds the{" "}
          <span className="font-mono tabular-nums">0.014</span> harness proxy threshold;
          production refusal is citation validation with refusal on
          insufficient evidence (heuristic marker/evidence checks, not
          semantic verification).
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
        eyebrow="Stage timing"
        title="Retrieval latency breakdown"
        note="hybrid means · ms per query"
      />
      <div className="px-3 pt-4" role="img" aria-label="Horizontal bar chart of measured retrieval stage latency: query embedding 502 milliseconds, fused SQL lookup (HNSW plus GIN plus RRF) 512 milliseconds, total retrieval 1,015 milliseconds.">
        <ResponsiveContainer width="100%" height={168}>
          <BarChart data={LATENCY_DATA} layout="vertical" margin={{ top: 0, right: 72, bottom: 0, left: 8 }} barCategoryGap="26%">
            <ChartGradients palette={palette} idPrefix="latency" />
            <CartesianGrid horizontal={false} stroke={palette.grid} strokeOpacity={0.65} strokeDasharray="3 3" />
            <XAxis type="number" hide domain={[0, 1500]} />
            <YAxis
              type="category"
              dataKey="stage"
              width={132}
              tick={{ fontSize: 11, fill: palette.label, fontFamily: SANS_FONT, fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: palette.cursor }}
              content={<LatencyTooltip palette={palette} />}
            />
            <Bar dataKey="ms" radius={[0, 6, 6, 0]} maxBarSize={28}>
              {LATENCY_DATA.map((entry) => (
                <Cell
                  key={entry.stage}
                  fill={entry.stage === "Total retrieval" ? "url(#latency-total)" : "url(#latency-hybrid)"}
                />
              ))}
              <LabelList
                dataKey="ms"
                position="right"
                formatter={(v) => `${Number(v ?? 0).toLocaleString()} ms`}
                style={{ fontSize: 11, fontWeight: 600, fill: palette.label, fontFamily: MONO_FONT }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="space-y-1.5 border-t px-5 py-3 font-sans text-xs leading-relaxed text-muted-foreground">
        <p>
          Stages exactly as instrumented in{" "}
          <span className="font-mono text-foreground">RetrievalTraceSnapshot.latencyMs</span> —
          query embedding, then one fused SQL lookup (HNSW cosine + tsvector GIN + RRF).
        </p>
        <p>
          Prev/next neighbor fetch runs after the fused query and is excluded from
          totalRetrieval (<span className="font-mono text-foreground">retrieval.ts</span>).
        </p>
      </figcaption>
    </figure>
  );
}

export function CorpusStats() {
  const reduceMotion = useReducedMotion();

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
            <tr className="border-b bg-muted/30 text-left font-sans text-xs font-medium text-muted-foreground">
              <th scope="col" className="px-5 py-2.5 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-primary/70" aria-hidden="true" />
                  Ticker
                </span>
              </th>
              <th scope="col" className="px-5 py-2.5 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Landmark className="h-3.5 w-3.5 text-primary/70" aria-hidden="true" />
                  Company
                </span>
              </th>
              <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-primary/70" aria-hidden="true" />
                  Fiscal year
                </span>
              </th>
              <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-primary/70" aria-hidden="true" />
                  Form
                </span>
              </th>
              <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Hash className="h-3.5 w-3.5 text-primary/70" aria-hidden="true" />
                  Chunks
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {CORPUS_ROWS.map((row, rowIndex) => (
              <motion.tr
                key={`${row.ticker}-${row.fy}`}
                initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: "some" }}
                transition={{ duration: 0.45, delay: rowIndex * 0.05, ease: [0.16, 1, 0.3, 1] }}
                className={`border-b transition-colors last:border-b-0 hover:bg-primary/[0.06] ${rowIndex % 2 === 1 ? "bg-muted/40" : ""}`}
              >
                <td className="px-5 py-2.5">
                  <span className="inline-flex rounded-md bg-primary/10 px-2 py-0.5 font-mono text-[12px] font-bold text-primary tabular-nums ring-1 ring-primary/25 ring-inset">
                    {row.ticker}
                  </span>
                </td>
                <td className="px-5 py-2.5 text-muted-foreground">{row.company}</td>
                <td className="px-5 py-2.5 text-right font-mono text-[13px] tabular-nums">FY{row.fy}</td>
                <td className="px-5 py-2.5 text-right font-mono text-[13px] tabular-nums">10-K</td>
                <td className="px-5 py-2.5 text-right font-mono text-[13px] font-medium tabular-nums">{row.chunks.toLocaleString()}</td>
              </motion.tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-primary/25 bg-primary/[0.06] font-sans text-sm font-semibold">
              <td className="px-5 py-3" colSpan={4}>
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-primary/70" aria-hidden="true" />
                  Total corpus
                </span>
              </td>
              <td className="px-5 py-3 text-right">
                <span className="font-mono font-bold tabular-nums">{TOTAL_CHUNKS.toLocaleString()}</span> chunks
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="border-t px-5 py-3 font-sans text-xs leading-relaxed text-muted-foreground">
        Counts queried live from Neon Postgres — chunks grouped by ticker · fiscal year
        (documents.chunk_count matches).
      </p>
    </div>
  );
}
