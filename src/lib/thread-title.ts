const DEFAULT_THREAD_TITLES = new Set([
  "new filing analysis",
  "untitled analysis",
]);

const MAX_TITLE_CHARS = 48;
const MAX_TITLE_WORDS = 6;

export function isDefaultThreadTitle(title: string): boolean {
  return DEFAULT_THREAD_TITLES.has(title.trim().toLowerCase());
}

/**
 * Derive a concise thread title from the first prompt: first ~6 words,
 * whitespace-collapsed, capped at 48 chars by dropping whole trailing
 * words (never slicing mid-word on multi-word prompts).
 */
export function deriveThreadTitle(prompt: string): string {
  const cleaned = prompt
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'`#>*\-–—•]+/, "")
    .trim();

  if (!cleaned) return "New Filing Analysis";

  const picked = cleaned.split(" ").slice(0, MAX_TITLE_WORDS);
  while (picked.length > 1 && picked.join(" ").length > MAX_TITLE_CHARS) {
    picked.pop();
  }

  let title = picked.join(" ");
  if (title.length > MAX_TITLE_CHARS) {
    title = title.slice(0, MAX_TITLE_CHARS);
  }

  return title.charAt(0).toUpperCase() + title.slice(1);
}
