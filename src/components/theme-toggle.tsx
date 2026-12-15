"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const THEME_STORAGE_KEY = "filingdesk-theme";

function subscribeToThemeClass(onStoreChange: () => void) {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getIsDarkSnapshot() {
  return document.documentElement.classList.contains("dark");
}

function getServerIsDarkSnapshot() {
  return false;
}

/**
 * Landing-page theme toggle using the exact same mechanism as /workspace:
 * persisted under the `filingdesk-theme` localStorage key and applied via
 * the `dark` class on <html>. State is derived from the DOM class with
 * useSyncExternalStore (hydration-safe, no effect setState).
 */
export function ThemeToggle() {
  const isDark = useSyncExternalStore(
    subscribeToThemeClass,
    getIsDarkSnapshot,
    getServerIsDarkSnapshot
  );

  // Apply the persisted preference on mount (same resolution /workspace
  // uses). DOM write only — React state follows via the subscription above.
  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    const dark =
      saved === "dark"
        ? true
        : saved === "light"
          ? false
          : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", dark);
  }, []);

  const handleToggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    window.localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label="Toggle theme"
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className="inline-flex cursor-pointer items-center justify-center rounded-md border bg-muted/40 p-2 text-muted-foreground transition-all hover:scale-105 hover:bg-muted hover:text-foreground active:scale-95"
    >
      {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
