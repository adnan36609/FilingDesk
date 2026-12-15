"use client";

import { useEffect } from "react";
import { Command } from "cmdk";
import {
  BarChart2,
  Calendar,
  Download,
  Home,
  Monitor,
  Moon,
  Plus,
  Search,
  Sun,
  XCircle,
} from "lucide-react";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableTickers: string[];
  availableYears: number[];
  selectedTicker: string | null;
  selectedYear: number | null;
  onSelectTicker: (ticker: string | null) => void;
  onSelectYear: (year: number | null) => void;
  onCreateChat: () => void;
  onExportChat: () => void;
  canExport: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  navigateTo?: (href: string) => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  availableTickers,
  availableYears,
  selectedTicker,
  selectedYear,
  onSelectTicker,
  onSelectYear,
  onCreateChat,
  onExportChat,
  canExport,
  isDark,
  onToggleTheme,
  navigateTo,
}: CommandPaletteProps) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
      if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [open, onOpenChange]);

  if (!open) return null;

  const runAndClose = (fn: () => void) => {
    fn();
    onOpenChange(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-background/70 px-4 pt-[14vh] backdrop-blur-xs"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="FilingDesk Command Palette">
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
            <Command.Input
              autoFocus
              placeholder="Filter ticker, fiscal year, switch theme, or export thread…"
              className="flex h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>

          <Command.List className="max-h-80 overflow-y-auto p-2">
            <Command.Empty className="py-6 text-center text-xs text-muted-foreground">
              No matching workstation commands.
            </Command.Empty>

            {navigateTo && (
              <Command.Group
                heading="Navigation"
                className="px-1 py-1 text-[11px] font-semibold text-muted-foreground"
              >
                <Command.Item
                  onSelect={() => runAndClose(() => navigateTo("/workspace"))}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs text-foreground aria-selected:bg-muted"
                >
                  <Monitor className="h-3.5 w-3.5 text-primary" />
                  <span>Open Research Workspace</span>
                </Command.Item>
                <Command.Item
                  onSelect={() => runAndClose(() => navigateTo("/"))}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs text-foreground aria-selected:bg-muted"
                >
                  <Home className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Go to Landing Page</span>
                </Command.Item>
              </Command.Group>
            )}

            <Command.Group
              heading="Workspace Actions"
              className="px-1 py-1 text-[11px] font-semibold text-muted-foreground"
            >
              <Command.Item
                onSelect={() => runAndClose(onCreateChat)}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs text-foreground aria-selected:bg-muted"
              >
                <Plus className="h-3.5 w-3.5 text-primary" />
                <span>New Analyst Thread</span>
              </Command.Item>

              <Command.Item
                onSelect={() => runAndClose(onToggleTheme)}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs text-foreground aria-selected:bg-muted"
              >
                {isDark ? (
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-primary" />
                )}
                <span>
                  Switch to {isDark ? "Light" : "Dark"} Financial Theme
                </span>
              </Command.Item>

              {canExport && (
                <Command.Item
                  onSelect={() => runAndClose(onExportChat)}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs text-foreground aria-selected:bg-muted"
                >
                  <Download className="h-3.5 w-3.5 text-primary" />
                  <span>Export Active Thread (.md)</span>
                </Command.Item>
              )}

              {(selectedTicker || selectedYear) && (
                <Command.Item
                  onSelect={() =>
                    runAndClose(() => {
                      onSelectTicker(null);
                      onSelectYear(null);
                    })
                  }
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs text-foreground aria-selected:bg-muted"
                >
                  <XCircle className="h-3.5 w-3.5 text-destructive" />
                  <span>Clear All Ticker & Fiscal Year Filters</span>
                </Command.Item>
              )}
            </Command.Group>

            <Command.Group
              heading="Filter by Ticker"
              className="mt-1 px-1 py-1 text-[11px] font-semibold text-muted-foreground"
            >
              <Command.Item
                onSelect={() => runAndClose(() => onSelectTicker(null))}
                className="flex cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs text-foreground aria-selected:bg-muted"
              >
                <span className="flex items-center gap-2">
                  <BarChart2 className="h-3.5 w-3.5 text-muted-foreground" />
                  All Indexed Tickers
                </span>
                {selectedTicker === null && (
                  <span className="font-mono text-[10px] text-primary">
                    Active
                  </span>
                )}
              </Command.Item>
              {availableTickers.map((t) => (
                <Command.Item
                  key={t}
                  onSelect={() =>
                    runAndClose(() =>
                      onSelectTicker(selectedTicker === t ? null : t)
                    )
                  }
                  className="flex cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs text-foreground aria-selected:bg-muted"
                >
                  <span className="flex items-center gap-2">
                    <BarChart2 className="h-3.5 w-3.5 text-primary" />
                    {t}
                  </span>
                  {selectedTicker === t && (
                    <span className="font-mono text-[10px] text-primary">
                      Active
                    </span>
                  )}
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group
              heading="Filter by Fiscal Year"
              className="mt-1 px-1 py-1 text-[11px] font-semibold text-muted-foreground"
            >
              {availableYears.map((yr) => (
                <Command.Item
                  key={yr}
                  onSelect={() =>
                    runAndClose(() =>
                      onSelectYear(selectedYear === yr ? null : yr)
                    )
                  }
                  className="flex cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs text-foreground aria-selected:bg-muted"
                >
                  <span className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                    FY{yr}
                  </span>
                  {selectedYear === yr && (
                    <span className="font-mono text-[10px] text-primary">
                      Active
                    </span>
                  )}
                </Command.Item>
              ))}
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}