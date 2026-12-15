"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { CitationSnapshot } from "@/types/rag";

interface CitationPillProps {
  citation: CitationSnapshot;
  isSelected: boolean;
  onSelect: (citation: CitationSnapshot) => void;
}

export function CitationPill({
  citation,
  isSelected,
  onSelect,
}: CitationPillProps) {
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