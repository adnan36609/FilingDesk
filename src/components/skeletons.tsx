"use client";

import { motion } from "framer-motion";

export function ChatSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-5 py-4" aria-label="Loading thread">
      {Array.from({ length: 3 }).map((_, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.08, duration: 0.25 }}
          className="space-y-2.5 rounded-xl border bg-card/70 p-4"
        >
          <div className="flex items-center gap-2">
            <div className="h-4 w-16 animate-pulse rounded bg-muted" />
            <div className="h-4 w-28 animate-pulse rounded bg-muted" />
          </div>
          <div className="space-y-2 pt-1">
            <div className="h-3.5 w-11/12 animate-pulse rounded bg-muted" />
            <div className="h-3.5 w-4/5 animate-pulse rounded bg-muted" />
            <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted" />
          </div>
        </motion.div>
      ))}
    </div>
  );
}

export function SidebarListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-1.5 px-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-2 rounded-md border border-transparent bg-background/50 px-2.5 py-2"
        >
          <div className="h-3.5 w-3.5 shrink-0 animate-pulse rounded bg-muted" />
          <div className="h-3.5 flex-1 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}