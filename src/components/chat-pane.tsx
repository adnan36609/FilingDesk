"use client";

import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpRight,
  Command as CommandIcon,
  Download,
  Loader2,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CitationPill } from "@/components/citation-pill";
import { ChatSkeleton } from "@/components/skeletons";
import { cn } from "@/lib/utils";
import type { CitationSnapshot, RetrievalTraceSnapshot } from "@/types/rag";

export interface WorkstationMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  insufficientEvidence?: boolean;
  citations?: CitationSnapshot[];
  retrievalTrace?: RetrievalTraceSnapshot | null;
}

interface ChatPaneProps {
  messages: WorkstationMessage[];
  isLoadingMessages?: boolean;
  isStreaming: boolean;
  statusLabel: string | null;
  availableTickers: string[];
  availableYears: number[];
  selectedTicker: string | null;
  selectedYear: number | null;
  onChangeTicker: (ticker: string | null) => void;
  onChangeYear: (year: number | null) => void;
  onSendPrompt: (prompt: string) => void;
  activeCitation: CitationSnapshot | null;
  onSelectCitation: (citation: CitationSnapshot) => void;
  onOpenCommandPalette?: () => void;
  onExportChat?: () => void;
  canExport?: boolean;
  isDark?: boolean;
  onToggleTheme?: () => void;
}


const STARTER_PLAYBOOKS = [
  {
    section: "ITEM 7 · MD&A",
    title: "Revenue Drivers & Segment Mix",
    prompt:
      "Summarize key revenue drivers and segment performance from Item 7 (MD&A).",
  },
  {
    section: "ITEM 1A · RISKS",
    title: "Supply Chain, Regulatory & AI Risks",
    prompt:
      "What are the primary supply chain, regulatory, or AI risk factors disclosed in Item 1A?",
  },
  {
    section: "FINANCIALS",
    title: "Margins, R&D & Cash Flow",
    prompt:
      "Compare operating margin, R&D spend, or cash flow figures reported in the filing tables.",
  },
  {
    section: "CAPITAL RETURN",
    title: "Share Repurchases & Dividends",
    prompt:
      "What is the company's reported share repurchase or dividend capital return policy?",
  },
];

function renderInlineCitations(
  text: string,
  citations: CitationSnapshot[],
  activeCitation: CitationSnapshot | null,
  onSelectCitation: (citation: CitationSnapshot) => void
) {
  const parts = text.split(/(\[\d+\])/g);

  return parts.map((part, idx) => {
    const match = /^\[(\d+)\]$/.exec(part);
    if (!match) return <React.Fragment key={idx}>{part}</React.Fragment>;

    const num = Number(match[1]);
    const found = citations.find((c) => c.citationNumber === num);
    if (!found) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }

    const isSelected =
      activeCitation?.citationNumber === num &&
      activeCitation?.chunkId === found.chunkId;

    return (
      <button
        key={`${idx}-${found.chunkId}`}
        type="button"
        onClick={() => onSelectCitation(found)}
        className={cn(
          "mx-0.5 inline-flex h-5 min-w-5 cursor-pointer items-center justify-center rounded border px-1 align-baseline font-mono text-[11px] font-semibold transition-colors",
          isSelected
            ? "border-primary bg-primary font-semibold text-primary-foreground shadow-sm"
            : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
        )}
        title={`Inspect source [${num}]: ${found.ticker} FY${found.fiscalYear} — ${found.itemSection}`}
      >
        {num}
      </button>
    );
  });
}

function FormattedAssistantContent({
  content,
  citations,
  activeCitation,
  onSelectCitation,
  showCursor,
}: {
  content: string;
  citations: CitationSnapshot[];
  activeCitation: CitationSnapshot | null;
  onSelectCitation: (citation: CitationSnapshot) => void;
  showCursor?: boolean;
}) {
  const transformChildren = (children: React.ReactNode): React.ReactNode => {
    if (typeof children === "string") {
      return renderInlineCitations(
        children,
        citations,
        activeCitation,
        onSelectCitation
      );
    }
    if (Array.isArray(children)) {
      return children.map((child, idx) => (
        <React.Fragment key={idx}>{transformChildren(child)}</React.Fragment>
      ));
    }
    if (
      React.isValidElement<{ children?: React.ReactNode }>(children) &&
      children.props.children !== undefined
    ) {
      try {
        return React.cloneElement(children, {
          children: transformChildren(children.props.children),
        });
      } catch {
        return children;
      }
    }
    return children;
  };

  return (
    <div className="prose prose-sm max-w-none overflow-x-auto dark:prose-invert prose-p:leading-relaxed prose-pre:bg-muted prose-table:text-xs">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => (
            <p className="mb-2.5 text-[15px] leading-relaxed last:mb-0">{transformChildren(children)}</p>
          ),
          li: ({ children }) => (
            <li className="mb-1 text-[15px] leading-relaxed">{transformChildren(children)}</li>
          ),
          td: ({ children }) => (
            <td className="border px-2 py-1.5 text-[13px] leading-relaxed">{transformChildren(children)}</td>
          ),
          th: ({ children }) => (
            <th className="border bg-muted/60 px-2 py-1.5 text-left text-[13px] font-semibold">
              {transformChildren(children)}
            </th>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
      {showCursor && (
        <motion.span
          className="ml-1 inline-block h-4 w-1.5 rounded-xs bg-primary align-middle"
          animate={{ opacity: [1, 0, 1] }}
          transition={{ duration: 0.9, repeat: Infinity }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export function ChatPane({
  messages,
  isLoadingMessages = false,
  isStreaming,
  statusLabel,
  availableTickers,
  availableYears,
  selectedTicker,
  selectedYear,
  onChangeTicker,
  onChangeYear,
  onSendPrompt,
  activeCitation,
  onSelectCitation,
  onOpenCommandPalette,
  onExportChat,
  canExport,
  isDark = false,
  onToggleTheme,
}: ChatPaneProps) {
  const reduceMotion = useReducedMotion();
  const canExportThread = canExport ?? messages.length > 0;
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: isStreaming ? "auto" : "smooth",
    });
  }, [messages.length, isStreaming, statusLabel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput("");
    onSendPrompt(trimmed);
  };

  return (
    <section className="workspace-canvas flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-transparent px-5 py-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-sans text-xs font-medium text-muted-foreground">
            Ticker
          </span>
          <button
            type="button"
            onClick={() => onChangeTicker(null)}
            className={cn(
              "cursor-pointer rounded-full border px-2.5 py-1 font-sans text-xs font-medium shadow-2xs transition-all duration-200",
              selectedTicker === null
                ? "border-primary bg-primary font-semibold text-primary-foreground shadow-sm"
                : "border-border/80 bg-muted/40 text-muted-foreground transition-all duration-200 hover:border-primary/35 hover:text-foreground hover:shadow-sm motion-safe:hover:-translate-y-px"
            )}
          >
            All
          </button>
          {availableTickers.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onChangeTicker(selectedTicker === t ? null : t)}
              className={cn(
                "cursor-pointer rounded-full border px-2.5 py-1 font-mono text-xs font-medium tabular-nums shadow-2xs transition-all duration-200",
                selectedTicker === t
                  ? "border-primary bg-primary font-semibold text-primary-foreground shadow-sm"
                  : "border-border/80 bg-muted/40 text-muted-foreground transition-all duration-200 hover:border-primary/35 hover:text-foreground hover:shadow-sm motion-safe:hover:-translate-y-px"
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-sans text-xs font-medium text-muted-foreground">
            FY
          </span>
          <button
            type="button"
            onClick={() => onChangeYear(null)}
            className={cn(
              "cursor-pointer rounded-full border px-2.5 py-1 font-sans text-xs font-medium shadow-2xs transition-all duration-200",
              selectedYear === null
                ? "border-primary bg-primary font-semibold text-primary-foreground shadow-sm"
                : "border-border/80 bg-muted/40 text-muted-foreground transition-all duration-200 hover:border-primary/35 hover:text-foreground hover:shadow-sm motion-safe:hover:-translate-y-px"
            )}
          >
            All Years
          </button>
          {availableYears.map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => onChangeYear(selectedYear === yr ? null : yr)}
              className={cn(
                "cursor-pointer rounded-full border px-2.5 py-1 font-mono text-xs font-medium tabular-nums shadow-2xs transition-all duration-200",
                selectedYear === yr
                  ? "border-primary bg-primary font-semibold text-primary-foreground shadow-sm"
                  : "border-border/80 bg-muted/40 text-muted-foreground transition-all duration-200 hover:border-primary/35 hover:text-foreground hover:shadow-sm motion-safe:hover:-translate-y-px"
              )}
            >
              FY{yr}
            </button>
          ))}
          {(selectedTicker || selectedYear) && (
            <button
              type="button"
              onClick={() => {
                onChangeTicker(null);
                onChangeYear(null);
              }}
              className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          )}

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="ml-1 inline-flex cursor-pointer items-center justify-center rounded-md border bg-muted/40 p-1.5 text-muted-foreground shadow-2xs transition-colors hover:border-primary/35 hover:bg-muted hover:text-foreground"
              title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle theme"
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="hidden cursor-pointer items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 font-sans text-[11px] font-semibold text-muted-foreground shadow-2xs transition-colors hover:border-primary/35 hover:bg-muted hover:text-foreground sm:inline-flex"
              title="Open Command Palette (Ctrl+K / Cmd+K)"
            >
              <CommandIcon className="h-3 w-3" />
              <span>⌘K</span>
            </button>
          )}
        </div>
      </header>

      <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto px-5 py-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {isLoadingMessages ? (
            <ChatSkeleton />
          ) : messages.length === 0 && !isStreaming ? (
            <motion.div
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="mx-auto flex min-h-[calc(100dvh-13rem)] w-full max-w-4xl flex-col justify-center py-6"
            >
              <div className="w-full space-y-6">
                <div className="relative space-y-2.5 border-b border-border/60 pb-6">
                  <p className="relative inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/[0.06] px-2.5 py-1 font-sans text-[11px] font-semibold text-primary">
                    SEC Form 10-K · Hybrid pgvector + FTS (RRF)
                  </p>
                  <h2 className="relative font-heading text-[32px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[1.05]">
                    10-K Filing Research &amp;{" "}
                    <span className="text-gradient-accent">Citation Workbench</span>
                  </h2>
                  <p className="relative max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
                    Answers are grounded in indexed filing passages with inline
                    citations and fail-closed refusal when source evidence is
                    insufficient.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {STARTER_PLAYBOOKS.map((item) => (
                    <button
                      key={item.section}
                      type="button"
                      onClick={() => onSendPrompt(item.prompt)}
                      className="group relative flex cursor-pointer flex-col justify-between gap-2 overflow-hidden rounded-lg border border-border bg-gradient-to-b from-card via-card to-primary/[0.05] p-5 text-left shadow-sm transition-all duration-200 motion-safe:hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-lg"
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
                          {item.section}
                        </span>
                        <ArrowUpRight
                          className="h-4 w-4 shrink-0 text-primary opacity-0 transition-all duration-200 group-hover:opacity-100 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="font-sans text-base font-bold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary">
                        {item.title}
                      </span>
                      <span className="line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
                        {item.prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : (
            <AnimatePresence initial={false} mode="popLayout">
              {messages.map((msg, idx) => {
                const isLastAssistantStreaming =
                  isStreaming &&
                  idx === messages.length - 1 &&
                  msg.role === "assistant";

                return (
                  <motion.div
                    key={msg.id}
                    layout="position"
                    initial={{ opacity: 0, y: 14, filter: "blur(3px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className={cn(
                      "flex flex-col",
                      msg.role === "user" ? "items-end" : "items-start"
                    )}
                  >
                    {msg.role === "user" ? (
                      <div className="max-w-[78%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-[15px] leading-relaxed text-primary-foreground shadow-2xs">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="w-full space-y-3 rounded-xl border bg-gradient-to-b from-card to-primary/[0.02] p-4 shadow-2xs transition-colors duration-200 hover:border-primary/25 sm:p-5">
                        {msg.insufficientEvidence && (
                          <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            Fail-Closed Refusal: Insufficient grounded evidence in
                            active filings
                          </div>
                        )}

                        <FormattedAssistantContent
                          content={msg.content}
                          citations={msg.citations ?? []}
                          activeCitation={activeCitation}
                          onSelectCitation={onSelectCitation}
                          showCursor={isLastAssistantStreaming}
                        />

                        {msg.citations && msg.citations.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5">
                            <span className="mr-1 font-sans text-xs font-semibold text-muted-foreground">
                              Cited Passages:
                            </span>
                            {msg.citations.map((c) => {
                              const isSelected =
                                activeCitation?.citationNumber ===
                                c.citationNumber &&
                                activeCitation?.chunkId === c.chunkId;
                              return (
                                <CitationPill
                                  key={`${c.chunkId}-${c.citationNumber}`}
                                  citation={c}
                                  isSelected={isSelected}
                                  onSelect={onSelectCitation}
                                />
                              );
                            })}
                            {msg.retrievalTrace && (
                              <Badge
                                variant="outline"
                                className="ml-auto font-mono text-[10px] font-normal"
                              >
                                {msg.retrievalTrace.latencyMs.totalRetrieval}ms
                                retrieval
                              </Badge>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}

          {isStreaming && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2.5 rounded-lg border bg-muted/40 px-3.5 py-2.5 font-sans text-[13px] text-muted-foreground"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              <span>{statusLabel || "Retrieving hybrid chunks..."}</span>
            </motion.div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      <div className="shrink-0 border-t border-border/70 bg-transparent p-4 shadow-2xs">
        <form
          onSubmit={handleSubmit}
          className="group relative mx-auto flex max-w-3xl items-end gap-2 rounded-lg border border-border bg-card p-2 shadow-sm transition-all duration-200 before:absolute before:inset-x-3 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-primary/50 before:to-transparent before:opacity-60 before:transition-opacity focus-within:before:opacity-100 focus-within:border-primary/60 focus-within:shadow-[0_0_0_3px_rgba(37,99,235,0.18),0_10px_36px_-16px_rgba(37,99,235,0.45)] focus-within:ring-2 focus-within:ring-primary/20"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            placeholder="Ask about revenue, margins, risk factors, or balance sheet tables..."
            className="max-h-36 min-h-9 flex-1 resize-none bg-transparent px-2.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground"
          />
          {onExportChat && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={onExportChat}
              disabled={!canExportThread || isStreaming}
              title="Export thread (.md)"
              aria-label="Export thread (.md)"
              className="h-8 w-8 shrink-0 cursor-pointer rounded-lg shadow-2xs transition-colors hover:border-primary/40 hover:text-primary"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim() || isStreaming}
            aria-label="Send prompt"
            className="h-8 w-8 shrink-0 cursor-pointer rounded-lg shadow-sm transition-transform motion-safe:hover:scale-105 motion-safe:active:scale-95 disabled:motion-safe:hover:scale-100"
          >
            <ArrowUp className="h-4 w-4 transition-transform duration-200 motion-safe:group-hover:-translate-y-0.5" aria-hidden="true" />
          </Button>
        </form>
      </div>
    </section>
  );
}