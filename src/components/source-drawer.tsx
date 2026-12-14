"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Layers,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { CitationSnapshot, RetrievalTraceSnapshot } from "@/types/rag";

/**
 * Chunk text can contain raw markdown bold markers (**...**). The drawer
 * renders passages as plain text, so strip the markers instead of showing
 * literal asterisks.
 */
function stripMarkdownBold(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*\*/g, "");
}

interface SourceDrawerProps {
  citation: CitationSnapshot | null;
  trace: RetrievalTraceSnapshot | null;
  onClose: () => void;
  widthPx?: number;
}

export function SourceDrawer({
  citation,
  trace,
  onClose,
  widthPx = 384,
}: SourceDrawerProps) {
  const [showPassage, setShowPassage] = useState(true);
  const [showContext, setShowContext] = useState(true);
  const [showTrace, setShowTrace] = useState(true);

  useEffect(() => {
    if (!citation) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [citation, onClose]);

  return (
    <AnimatePresence mode="wait">
      {citation && (
        <motion.aside
          key={`${citation.chunkId}-${citation.citationNumber}`}
          initial={{ x: 48, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 48, opacity: 0 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
          style={{ width: widthPx }}
          className="fixed top-0 bottom-24 right-0 z-40 flex min-h-0 max-w-full shrink-0 flex-col overflow-hidden border-l bg-muted/20 shadow-xl lg:static lg:h-full lg:bottom-auto lg:top-auto lg:z-auto lg:shadow-none"
        >
            <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background/95 backdrop-blur-xs">
              <div className="flex shrink-0 items-center justify-between border-b bg-background px-4 py-3">
                <div className="flex items-center gap-2">
                  <Badge className="h-5 px-1.5 font-mono text-xs">
                    [{citation.citationNumber}]
                  </Badge>
                  <span className="text-sm font-semibold">Source Passage</span>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={onClose}
                  className="h-7 w-7 cursor-pointer"
                  aria-label="Close source drawer"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <div className="space-y-4 pb-8">
                  <div className="space-y-1.5 rounded-lg border bg-card p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold">{citation.ticker}</span>
                      <Badge variant="secondary" className="h-4 text-[10px]">
                        FY{citation.fiscalYear}
                      </Badge>
                      <Badge variant="outline" className="h-4 text-[10px]">
                        {citation.filingType}
                      </Badge>
                      <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                        Chunk #{citation.chunkIndex}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-muted-foreground">
                      {citation.companyName}
                    </p>
                    <p className="text-xs font-semibold text-primary">
                      {citation.itemSection}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setShowPassage((v) => !v)}
                      className="flex w-full cursor-pointer items-center justify-between text-xs font-semibold text-foreground"
                    >
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                        Cited Passage
                      </span>
                      {showPassage ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {showPassage && (
                      <div className="overflow-x-auto whitespace-pre-wrap wrap-break-word rounded-lg border border-primary/30 bg-card p-3 text-xs leading-relaxed">
                        {stripMarkdownBold(citation.content)}
                      </div>
                    )}
                  </div>

                  <Separator />

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowContext((v) => !v)}
                      className="flex w-full cursor-pointer items-center justify-between text-xs font-semibold text-foreground"
                    >
                      <span className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                        Surrounding Context
                      </span>
                      {showContext ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {showContext && (
                      <div className="space-y-2.5">
                        {citation.prevContent ? (
                          <div className="overflow-x-auto rounded-md border bg-muted/40 p-2.5">
                            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Previous Chunk (#{citation.chunkIndex - 1})
                            </div>
                            <p className="whitespace-pre-wrap wrap-break-word text-[11px] leading-relaxed text-muted-foreground">
                              {stripMarkdownBold(citation.prevContent)}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[11px] text-muted-foreground">
                            No preceding chunk in section.
                          </p>
                        )}

                        {citation.nextContent ? (
                          <div className="overflow-x-auto rounded-md border bg-muted/40 p-2.5">
                            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Next Chunk (#{citation.chunkIndex + 1})
                            </div>
                            <p className="whitespace-pre-wrap wrap-break-word text-[11px] leading-relaxed text-muted-foreground">
                              {stripMarkdownBold(citation.nextContent)}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[11px] text-muted-foreground">
                            No following chunk in section.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <Separator />

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowTrace((v) => !v)}
                      className="flex w-full cursor-pointer items-center justify-between text-xs font-semibold text-foreground"
                    >
                      <span className="flex items-center gap-1.5">
                        <Activity className="h-3.5 w-3.5 text-muted-foreground" />
                        Retrieval Trace
                      </span>
                      {showTrace ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {showTrace && (
                      <div className="space-y-2 rounded-lg border bg-card p-3 text-xs">
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="rounded border bg-muted/30 p-2">
                            <div className="text-[10px] text-muted-foreground">
                              Vector Rank
                            </div>
                            <div className="mt-0.5 font-mono text-xs font-semibold">
                              {citation.vectorRank ? `#${citation.vectorRank}` : "—"}
                            </div>
                          </div>
                          <div className="rounded border bg-muted/30 p-2">
                            <div className="text-[10px] text-muted-foreground">
                              FTS Rank
                            </div>
                            <div className="mt-0.5 font-mono text-xs font-semibold">
                              {citation.ftsRank ? `#${citation.ftsRank}` : "—"}
                            </div>
                          </div>
                          <div className="rounded border bg-muted/30 p-2">
                            <div className="text-[10px] text-muted-foreground">
                              RRF Score
                            </div>
                            <div className="mt-0.5 font-mono text-xs font-semibold">
                              {citation.rrfScore.toFixed(4)}
                            </div>
                          </div>
                        </div>

                        {trace && (
                          <div className="space-y-1 border-t pt-2 text-[11px] text-muted-foreground">
                            <div className="flex justify-between">
                              <span>Query Embedding</span>
                              <span className="font-mono">
                                {trace.latencyMs.embedding} ms
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Hybrid Vector + FTS</span>
                              <span className="font-mono">
                                {trace.latencyMs.hybridSearch} ms
                              </span>
                            </div>
                            <div className="flex justify-between font-medium text-foreground">
                              <span>Total Retrieval</span>
                              <span className="font-mono">
                                {trace.latencyMs.totalRetrieval} ms
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}