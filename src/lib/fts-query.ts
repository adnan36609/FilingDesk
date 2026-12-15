/**
 * Natural-language questions rarely share every word with the target
 * chunk ("drove", "primary", "disclosed" are often absent), so an
 * implicit-AND tsquery (plainto/websearch) returns no FTS matches at
 * all. Instead we extract meaningful tokens — punctuation removed,
 * stopwords dropped, duplicates collapsed — and OR them together for
 * `to_tsquery('english', ...)`. Ranking still comes from `ts_rank_cd`,
 * so chunks matching more / rarer terms rank higher, while exact
 * figures and acronyms remain searchable tokens.
 */

const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "what", "which", "who", "whom", "whose", "when", "where", "why", "how",
  "do", "does", "did", "can", "could", "will", "would", "shall", "should",
  "may", "might", "must", "of", "in", "on", "at", "to", "for", "from",
  "by", "with", "and", "or", "but", "if", "then", "than", "as", "it",
  "its", "this", "that", "these", "those", "there", "their", "they",
  "them", "he", "she", "we", "you", "i", "me", "my", "our", "your",
  "his", "her", "us", "am", "about", "into", "over", "under", "between",
  "per", "via",
]);

const MAX_TOKENS = 16;

function extractTokens(input: string): string[] {
  return input.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function usable(token: string): boolean {
  return token.length >= 2 || /^\d$/.test(token);
}

/**
 * Expand letter/digit-blended tokens ("fy2025" -> "fy2025", "fy", "2025")
 * so a year or figure embedded in an alphanumeric token can still match
 * chunk text, which spells it separately ("fiscal 2025").
 */
function expandBlendedTokens(tokens: string[]): string[] {
  const expanded: string[] = [];
  for (const token of tokens) {
    expanded.push(token);
    if (/[a-z]/.test(token) && /\d/.test(token)) {
      for (const part of token.match(/[a-z]+|\d+/g) ?? []) {
        if (part !== token) expanded.push(part);
      }
    }
  }
  return expanded;
}

/**
 * Build an OR-combined tsquery operand string from a natural-language
 * question. Returns "" only when the input contains no alphanumeric
 * tokens at all (Postgres treats the empty tsquery as matching nothing).
 */
export function buildFtsQuery(input: string): string {
  const allTokens = extractTokens(input);
  const meaningful = allTokens.filter(
    (token) => usable(token) && !STOPWORDS.has(token)
  );

  const source = meaningful.length > 0 ? meaningful : allTokens.filter(usable);
  const unique = [...new Set(expandBlendedTokens(source).filter(usable))].slice(
    0,
    MAX_TOKENS
  );

  return unique.join(" | ");
}
