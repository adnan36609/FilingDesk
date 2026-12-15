/**
 * Citation validation with refusal on insufficient evidence.
 *
 * Heuristic, marker-level checks only: the retrieval evidence flag, that
 * every [n] marker is in range (1..maxCitations), and that at least one
 * valid citation survives (or the model itself reported insufficient
 * evidence). Out-of-range markers are stripped; when evidence is absent
 * or no valid citation remains, the answer is replaced with
 * INSUFFICIENT_EVIDENCE_MESSAGE. This guarantees citation form and
 * evidence presence — it does not semantically verify that cited
 * passages support each claim.
 */
export const INSUFFICIENT_EVIDENCE_MESSAGE =
    "Insufficient evidence in the indexed filings to answer this question reliably. Please refine your query or adjust the ticker/fiscal year filters.";

const GROUPED_CITATION_REGEX = /\[(\d+(?:\s*,\s*\d+)+)\]/g;
const CITATION_TOKEN_REGEX = /\[(\d+)\]/g;

export interface CitationValidationResult {
    sanitizedText: string;
    citedIndices: number[];
    hasInvalidCitations: boolean;
    shouldRefuse: boolean;
}


export function normalizeCitationBrackets(text: string): string {
    return text.replace(GROUPED_CITATION_REGEX, (_match, group: string) =>
        group
            .split(",")
            .map((part) => `[${part.trim()}]`)
            .join(" ")
    );
}


export function validateCitations(
    rawText: string,
    maxCitations: number,
    hasEvidence: boolean
): CitationValidationResult {
    if (!hasEvidence || maxCitations <= 0) {
        return {
            sanitizedText: INSUFFICIENT_EVIDENCE_MESSAGE,
            citedIndices: [],
            hasInvalidCitations: false,
            shouldRefuse: true,
        };
    }

    const normalized = normalizeCitationBrackets(rawText);
    const validIndices = new Set<number>();
    let hasInvalidCitations = false;

    const sanitizedText = normalized.replace(
        CITATION_TOKEN_REGEX,
        (_match, numStr) => {
            const n = Number(numStr);
            if (Number.isInteger(n) && n >= 1 && n <= maxCitations) {
                validIndices.add(n);
                return `[${n}]`;
            }
            hasInvalidCitations = true;
            return "";
        }
    );

    const citedIndices = [...validIndices].sort((a, b) => a - b);
    const trimmed = sanitizedText.trim();

    const explicitRefusal =
        trimmed.length === 0 ||
        citedIndices.length === 0 ||
        /insufficient evidence|not found in the provided filings|cannot verify from the filings/i.test(
            trimmed
        );

    if (explicitRefusal) {
        return {
            sanitizedText: INSUFFICIENT_EVIDENCE_MESSAGE,
            citedIndices: [],
            hasInvalidCitations,
            shouldRefuse: true,
        };
    }

    return {
        sanitizedText,
        citedIndices,
        hasInvalidCitations,
        shouldRefuse: false,
    };
}