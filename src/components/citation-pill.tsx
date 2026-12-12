"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { CitationSnapshot } from "@/types/rag";

interface CitationPillProps {
  citation: CitationSnapshot;
  isSelected: boolean;
  onSelect: (citation: CitationSnapshot) => void;
}

function extractNumericSeries(content: string): number[] {
  const hasMarkdownTable = /\|.*\|/.test(content);
  if (!hasMarkdownTable) return [];

  const matches = content.match(/\$?\s*-?\d{1,3}(?:,\d{3})*(?:\.\d+)?%?/g) ?? [];
  const parsed = matches
    .map((raw) => {
      const cleaned = raw.replace(/[$,%\s]/g, "");
      const num = Number(cleaned);
      // Filter out 4-digit calendar years (e.g., 2023..2027) so financial metrics stand out
      if (!Number.isFinite(num) || (num >= 2018 && num <= 2030 && Number.isInteger(num))) {
        return null;
      }
      return num;
    })
    .filter((n): n is number => n !== null);

  return parsed.slice(0, 12);
}

function MiniSparkline({ data }: { data: number[] }) {
  if (data.length < 3) return null;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const width = 220;
  const height = 28;

  const points = data
    .map((val, idx) => {
      const x = (idx / (data.length - 1)) * width;
      const y = height - ((val - min) / span) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="mt-2 rounded border bg-muted/40 px-2 py-1.5">
      <div className="mb-1 flex items-center justify-between text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
        <span>Table Series Preview</span>
        <span className="font-mono">{data.length} pts</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-7 w-full overflow-visible text-primary"
        aria-hidden="true"
      >
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
      </svg>
    </div>
  );
}

export function CitationPill({
  citation,
  isSelected,
  onSelect,
}: CitationPillProps) {
  const series = useMemo(
    () => extractNumericSeries(citation.content),
    [citation.content]
  );

  return (
    <div className="group relative inline-flex">
      <motion.button
        type="button"
        whileHover={{ scale: 1.02, y: -1 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => onSelect(citation)}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
          isSelected
            ? "border-primary bg-primary text-primary-foreground shadow-xs"
            : "bg-muted/50 text-foreground hover:border-primary/50 hover:bg-muted"
        )}
      >
        <span className="font-mono font-semibold">[{citation.citationNumber}]</span>
        <span>
          {citation.ticker} FY{citation.fiscalYear}
        </span>
        <span
          className={cn(
            "hidden max-w-28 truncate text-[10px] sm:inline",
            isSelected ? "text-primary-foreground/80" : "text-muted-foreground"
          )}
        >
          {citation.itemSection}
        </span>
      </motion.button>

      {/* Rich Hover Tooltip */}
      <div
        role="tooltip"
        className="pointer-events-none invisible absolute bottom-full left-0 z-40 mb-2 w-76 translate-y-1 rounded-xl border bg-popover p-3 text-popover-foreground opacity-0 shadow-lg transition-all duration-150 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs font-semibold">{citation.companyName}</p>
          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
            Chunk #{citation.chunkIndex}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[11px] font-medium text-primary">
          {citation.itemSection}
        </p>
        <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-muted-foreground">
          {citation.content.slice(0, 220)}…
        </p>

        <MiniSparkline data={series} />

        <div className="mt-2 flex items-center justify-between border-t pt-1.5 font-mono text-[10px] text-muted-foreground">
          <span>Vec: {citation.vectorRank ? `#${citation.vectorRank}` : "—"}</span>
          <span>FTS: {citation.ftsRank ? `#${citation.ftsRank}` : "—"}</span>
          <span className="font-semibold text-foreground">
            RRF: {citation.rrfScore.toFixed(4)}
          </span>
        </div>
      </div>
    </div>
  );
}