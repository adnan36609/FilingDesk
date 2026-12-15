"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronsDownUp,
  ChevronsUpDown,
  ChevronDown,
  ChevronRight,
  Clock,
  FileSearch,
  FileText,
  Filter,
  MessageSquare,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { SidebarListSkeleton } from "@/components/skeletons";
import { cn } from "@/lib/utils";

export interface ChatThreadItem {
  id: string;
  title: string;
  filterTicker: string | null;
  filterFiscalYear: number | null;
  updatedAt: string;
}

export interface FilingDocumentItem {
  id: string;
  ticker: string;
  companyName: string;
  filingType: string;
  fiscalYear: number;
  chunkCount: number;
  status: string;
}

interface SidebarPaneProps {
  userName: string;
  userRole: string;
  isDemoActive: boolean;
  onActivateDemo: () => void;
  chats: ChatThreadItem[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onCreateChat: () => void;
  onDeleteChat: (chatId: string) => void;
  documents: FilingDocumentItem[];
  selectedTicker: string | null;
  onSelectTickerBadge: (ticker: string) => void;
  isLoadingWorkspace?: boolean;
  widthPx?: number;
}

const DEFAULT_FILINGS_HEIGHT = 192;
const MIN_FILINGS_HEIGHT = 108;
const FILING_ROW_ESTIMATE_PX = 58;
const FILING_HEADER_AND_PAD_PX = 56;

function normalizeThreadTitle(rawTitle: string): string {
  const cleaned = rawTitle.replace(/\s+/g, " ").trim();
  if (!cleaned || /^(new filing analysis|untitled analysis)$/i.test(cleaned)) {
    return "Untitled Analysis";
  }
  return cleaned.replace(/\.{2,}$/, "").trim();
}

function formatThreadRowTitle(rawTitle: string): string {
  const normalized = normalizeThreadTitle(rawTitle);
  if (normalized === "Untitled Analysis") return "New thread";
  if (normalized.length <= 44) return normalized;
  const cut = normalized.slice(0, 44);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : normalized.slice(0, 41).trimEnd())}…`;
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Recent";
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function SidebarPane({
  userName,
  userRole,
  isDemoActive,
  onActivateDemo,
  chats,
  activeChatId,
  onSelectChat,
  onCreateChat,
  onDeleteChat,
  documents,
  selectedTicker,
  onSelectTickerBadge,
  isLoadingWorkspace = false,
  widthPx = 288,
}: SidebarPaneProps) {
  const sidebarBodyRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const previousFilingsHeightRef = useRef<number>(DEFAULT_FILINGS_HEIGHT);

  const [filingsExpanded, setFilingsExpanded] = useState(true);
  const [filingsFocused, setFilingsFocused] = useState(false);
  const [filingsHeight, setFilingsHeight] = useState<number>(DEFAULT_FILINGS_HEIGHT);

  const [threadToDelete, setThreadToDelete] = useState<ChatThreadItem | null>(null);
  const [hoveredChat, setHoveredChat] = useState<{
    chat: ChatThreadItem;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!threadToDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setThreadToDelete(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [threadToDelete]);

  const clearHoverTimer = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handleThreadMouseEnter = (
    e: React.MouseEvent<HTMLDivElement>,
    chat: ChatThreadItem
  ) => {
    if (threadToDelete) return;
    clearHoverTimer();
    const rect = e.currentTarget.getBoundingClientRect();
    hoverTimerRef.current = window.setTimeout(() => {
      const clampedTop = Math.min(
        window.innerHeight - 168,
        Math.max(16, rect.top)
      );
      setHoveredChat({
        chat,
        top: clampedTop,
        left: rect.right + 12,
      });
    }, 240);
  };

  const handleThreadMouseLeave = () => {
    clearHoverTimer();
    setHoveredChat(null);
  };

  const handleToggleCollapse = () => {
    if (!filingsExpanded) {
      setFilingsExpanded(true);
    } else {
      setFilingsExpanded(false);
      setFilingsFocused(false);
    }
  };

  const handleToggleFocus = () => {
    setFilingsExpanded(true);

    if (!filingsFocused) {
      previousFilingsHeightRef.current = filingsHeight;
      const containerHeight = sidebarBodyRef.current?.clientHeight ?? 640;
      const maxAllowedHeight = Math.max(
        DEFAULT_FILINGS_HEIGHT,
        Math.floor(containerHeight * 0.65)
      );
      const desiredFullListHeight =
        FILING_HEADER_AND_PAD_PX + documents.length * FILING_ROW_ESTIMATE_PX;
      const targetHeight = Math.min(
        maxAllowedHeight,
        Math.max(filingsHeight + 120, desiredFullListHeight)
      );
      setFilingsHeight(targetHeight);
      setFilingsFocused(true);
    } else {
      setFilingsHeight(previousFilingsHeightRef.current);
      setFilingsFocused(false);
    }
  };

  const startVerticalResize = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      if (!filingsExpanded) {
        setFilingsExpanded(true);
      }
      setFilingsFocused(false);

      const startY = e.clientY;
      const startH = filingsHeight;
      const containerHeight = sidebarBodyRef.current?.clientHeight ?? 640;
      const maxH = Math.max(220, Math.floor(containerHeight * 0.75));

      const onMove = (ev: MouseEvent) => {
        const delta = startY - ev.clientY;
        const next = Math.min(maxH, Math.max(MIN_FILINGS_HEIGHT, startH + delta));
        setFilingsHeight(next);
        previousFilingsHeightRef.current = next;
      };

      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [filingsExpanded, filingsHeight]
  );

  const handleConfirmDelete = () => {
    if (!threadToDelete) return;
    const id = threadToDelete.id;
    setThreadToDelete(null);
    onDeleteChat(id);
  };

  return (
    <>
      <aside
        style={{ width: widthPx }}
        className="flex h-full shrink-0 flex-col overflow-hidden border-r border-border/80 bg-sidebar bg-gradient-to-b from-primary/[0.04] to-transparent text-sidebar-foreground shadow-2xs"
      >
        {/* Top Brand + New Thread */}
        <div className="shrink-0 space-y-2.5 p-4">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              aria-label="FilingDesk Home"
              className="group flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-primary to-primary/60 text-primary-foreground shadow-sm ring-1 ring-primary/25 transition-transform group-hover:scale-105">
                <FileSearch className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-sans text-sm font-bold tracking-tight text-foreground transition-colors group-hover:text-primary">
                  FilingDesk
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  SEC 10-K Copilot
                </p>
              </div>
            </Link>

            <Button
              size="sm"
              variant="outline"
              onClick={onCreateChat}
              className="h-7 shrink-0 cursor-pointer gap-1 px-2 font-sans text-xs font-semibold shadow-2xs transition-colors hover:border-primary/40 hover:text-primary"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </Button>
          </div>

          {/* Compact Analyst Session Strip */}
          <div
            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 shadow-2xs"
            title={`${userName} · ${userRole}`}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
              <span className="truncate font-sans text-xs font-semibold text-foreground">
                {userName}
              </span>
              {isDemoActive && (
                <Badge
                  variant="secondary"
                  className="h-4 shrink-0 px-1.5 font-sans text-[10px] font-semibold"
                >
                  Demo
                </Badge>
              )}
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={onActivateDemo}
              className="h-6 shrink-0 cursor-pointer gap-1 px-1.5 font-sans text-[11px] font-medium text-muted-foreground hover:text-foreground"
              title="Reset demo analyst session"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          </div>
        </div>

        <Separator />

        {/* Split Workspace: Analyst Threads + Indexed Filings */}
        <div ref={sidebarBodyRef} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex shrink-0 items-center justify-between px-4 pt-3 pb-1.5">
              <span className="font-sans text-xs font-semibold text-muted-foreground">
                Analyst Threads{" "}
                <span className="font-mono tabular-nums">({chats.length})</span>
              </span>
            </div>

            <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
              {isLoadingWorkspace ? (
                <SidebarListSkeleton rows={4} />
              ) : chats.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                  No threads yet. Click <strong>New</strong> or ask a filing question.
                </div>
              ) : (
                <div className="space-y-1">
                  {chats.map((chat) => {
                    const isActive = chat.id === activeChatId;
                    const rowTitle = formatThreadRowTitle(chat.title);

                    return (
                      <div
                        key={chat.id}
                        onMouseEnter={(e) => handleThreadMouseEnter(e, chat)}
                        onMouseLeave={handleThreadMouseLeave}
                        className={cn(
                          "group flex items-center justify-between gap-1 rounded-md border px-2.5 py-2 text-xs transition-all duration-200",
                          isActive
                            ? "border-primary/50 bg-primary/[0.08] font-semibold text-foreground shadow-2xs shadow-[inset_2px_0_0_0_var(--primary)]"
                            : "border-transparent text-muted-foreground hover:border-border hover:bg-background/70 hover:text-foreground"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectChat(chat.id)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                        >
                          <MessageSquare
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              isActive ? "text-primary" : "opacity-65"
                            )}
                          />
                          <span className="truncate">
                            {rowTitle}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            clearHoverTimer();
                            setHoveredChat(null);
                            setThreadToDelete(chat);
                          }}
                          className="ml-1 shrink-0 cursor-pointer rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
                          title="Delete thread"
                          aria-label={`Delete ${rowTitle}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Vertical Resize Handle Between Threads & Filings */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize indexed filings section"
            title="Drag to resize filings list • Double-click to reset"
            onMouseDown={startVerticalResize}
            onDoubleClick={() => {
              setFilingsExpanded(true);
              setFilingsFocused(false);
              setFilingsHeight(DEFAULT_FILINGS_HEIGHT);
              previousFilingsHeightRef.current = DEFAULT_FILINGS_HEIGHT;
            }}
            className="group relative flex h-2 shrink-0 cursor-row-resize items-center justify-center bg-transparent transition-colors hover:bg-primary/15"
          >
            <div className="h-px w-full bg-border group-hover:bg-primary/60" />
            <div className="absolute h-1 w-8 rounded-full bg-muted-foreground/30 group-hover:bg-primary" />
          </div>

          {/* Indexed Filings Library */}
          <div
            style={
              !filingsExpanded
                ? undefined
                : { height: `${filingsHeight}px` }
            }
            className={cn(
              "flex shrink-0 flex-col overflow-hidden transition-[height] duration-200 ease-out",
              !filingsExpanded && "h-auto"
            )}
          >
            <div className="flex shrink-0 items-center justify-between gap-1 px-4 pt-2 pb-1.5">
              <button
                type="button"
                onClick={handleToggleCollapse}
                className="flex min-w-0 cursor-pointer items-center gap-1 text-left font-sans text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                {filingsExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">
                  Indexed Filings{" "}
                  <span className="font-mono tabular-nums">({documents.length})</span>
                </span>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                {selectedTicker && (
                  <button
                    type="button"
                    onClick={() => onSelectTickerBadge(selectedTicker)}
                    className="inline-flex cursor-pointer items-center gap-0.5 rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary hover:bg-primary/25"
                    title="Clear ticker filter"
                  >
                    {selectedTicker}
                    <X className="h-2.5 w-2.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleFocus}
                  className={cn(
                    "cursor-pointer rounded p-1 text-muted-foreground transition-colors hover:bg-background hover:text-foreground",
                    filingsFocused && "bg-primary/15 text-primary"
                  )}
                  title={
                    filingsFocused
                      ? "Restore previous filings height"
                      : "Expand filings list upward"
                  }
                  aria-label="Toggle filings panel size"
                >
                  {filingsFocused ? (
                    <ChevronsDownUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronsUpDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {filingsExpanded && (
              <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-12">
                {isLoadingWorkspace ? (
                  <SidebarListSkeleton rows={3} />
                ) : documents.length === 0 ? (
                  <p className="py-3 text-xs text-muted-foreground">
                    No filings indexed yet. Run{" "}
                    <code className="text-[11px]">npx tsx scripts/ingest.ts</code>.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {documents.map((doc) => {
                      const isFiltered = selectedTicker === doc.ticker;
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => onSelectTickerBadge(doc.ticker)}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between rounded-md border px-2.5 py-2 text-left shadow-2xs transition-all duration-200",
                            isFiltered
                              ? "border-primary/60 bg-primary/[0.08]"
                              : "border-border/80 bg-background/80 hover:border-primary/35 hover:bg-primary/[0.04]"
                          )}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span
                                className={cn(
                                  "inline-flex rounded px-1.5 py-0.5 font-mono text-[11px] font-bold whitespace-nowrap tabular-nums ring-1 ring-inset",
                                  isFiltered
                                    ? "bg-primary text-primary-foreground ring-primary"
                                    : "bg-primary/10 text-primary ring-primary/25"
                                )}
                              >
                                {doc.ticker}
                              </span>
                              <Badge variant="outline" className="h-4 shrink-0 px-1.5 font-mono text-[10px] whitespace-nowrap">
                                FY{doc.fiscalYear}
                              </Badge>
                              <span className="shrink-0 font-mono text-[10px] whitespace-nowrap text-muted-foreground">
                                {doc.filingType}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                              {doc.companyName}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] font-medium whitespace-nowrap tabular-nums text-muted-foreground">
                            {doc.chunkCount} chunks
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Hover Insight Popover */}
      {hoveredChat && !threadToDelete && (
        <div
          style={{ top: hoveredChat.top, left: hoveredChat.left }}
          className="pointer-events-none fixed z-40 w-72 rounded-xl border bg-popover/95 p-3 text-popover-foreground shadow-xl backdrop-blur-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-xs font-semibold text-primary">
              Thread Insight
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {normalizeThreadTitle(hoveredChat.chat.title) === "Untitled Analysis"
                ? "Draft"
                : "Research"}
            </span>
          </div>

          <p className="mt-1 text-xs font-semibold leading-snug text-foreground">
            {normalizeThreadTitle(hoveredChat.chat.title) === "Untitled Analysis"
              ? "New thread"
              : normalizeThreadTitle(hoveredChat.chat.title)}
          </p>

          <div className="mt-2.5 space-y-1.5 border-t pt-2 font-sans text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Filter className="h-3 w-3 shrink-0 text-foreground/70" />
              <span>
                Scope:{" "}
                <strong className="font-medium text-foreground">
                  {hoveredChat.chat.filterTicker ?? "All Tickers"} ·{" "}
                  {hoveredChat.chat.filterFiscalYear
                    ? `FY${hoveredChat.chat.filterFiscalYear}`
                    : "All FY"}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="h-3 w-3 shrink-0 text-foreground/70" />
              <span>
                Updated:{" "}
                <strong className="font-medium text-foreground">
                  {formatRelativeTime(hoveredChat.chat.updatedAt)}
                </strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Centered Backdrop-Blurred Delete Confirmation Dialog */}
      {threadToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-thread-title"
          onClick={() => setThreadToDelete(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/55 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border bg-popover p-5 text-popover-foreground shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-destructive/12 text-destructive">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-sans text-xs font-semibold text-destructive">
                    Confirm Thread Deletion
                  </div>
                  <h3
                    id="delete-thread-title"
                    className="mt-0.5 font-sans text-base font-bold tracking-tight text-foreground"
                  >
                    Delete this research thread?
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setThreadToDelete(null)}
                className="cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Close confirmation dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-lg border bg-muted/40 p-3">
              <p className="text-xs font-semibold leading-snug text-foreground">
                {normalizeThreadTitle(threadToDelete.title)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-muted-foreground">
                <span>
                  Scope:{" "}
                  <strong className="font-medium text-foreground">
                    {threadToDelete.filterTicker ?? "All Tickers"} ·{" "}
                    {threadToDelete.filterFiscalYear
                      ? `FY${threadToDelete.filterFiscalYear}`
                      : "All FY"}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Updated:{" "}
                  <strong className="font-medium text-foreground">
                    {formatRelativeTime(threadToDelete.updatedAt)}
                  </strong>
                </span>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              This will permanently remove the thread and its message history from
              your workspace.
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setThreadToDelete(null)}
                className="cursor-pointer text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleConfirmDelete}
                className="cursor-pointer gap-1.5 text-xs font-semibold"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Thread
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}