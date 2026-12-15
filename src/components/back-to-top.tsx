"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp } from "lucide-react";

/**
 * Subtle hairline back-to-top button for the landing page. Appears after
 * scrolling past 600px and smooth-scrolls to the top (instant when the
 * user prefers reduced motion).
 */
export function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleClick = () => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          onClick={handleClick}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          aria-label="Back to top"
          className="fixed bottom-6 right-6 z-40 inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background/90 px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground shadow-sm backdrop-blur-xs transition-colors hover:border-primary/50 hover:text-primary"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          Top
        </motion.button>
      )}
    </AnimatePresence>
  );
}
