import { describe, expect, it } from "vitest";
import {
    INSUFFICIENT_EVIDENCE_MESSAGE,
    normalizeCitationBrackets,
    validateCitations,
} from "@/lib/citations";

describe("validateCitations", () => {
    it("refuses fail-closed when hasEvidence is false or maxCitations <= 0", () => {
        const noEvidence = validateCitations("Revenue grew 15% [1].", 3, false);
        expect(noEvidence.shouldRefuse).toBe(true);
        expect(noEvidence.sanitizedText).toBe(INSUFFICIENT_EVIDENCE_MESSAGE);
        expect(noEvidence.citedIndices).toEqual([]);

        const zeroMax = validateCitations("Revenue grew 15% [1].", 0, true);
        expect(zeroMax.shouldRefuse).toBe(true);
        expect(zeroMax.sanitizedText).toBe(INSUFFICIENT_EVIDENCE_MESSAGE);
    });

    it("normalizes grouped brackets [2, 5] into [2] [5] and extracts sorted unique indices", () => {
        expect(normalizeCitationBrackets("Risk factors [2, 5] and [1, 3, 2].")).toBe(
            "Risk factors [2] [5] and [1] [3] [2]."
        );

        const result = validateCitations(
            "Risk factors, supply chain, and export controls [2, 5].",
            5,
            true
        );

        expect(result.shouldRefuse).toBe(false);
        expect(result.hasInvalidCitations).toBe(false);
        expect(result.citedIndices).toEqual([2, 5]);
        expect(result.sanitizedText).toBe(
            "Risk factors, supply chain, and export controls [2] [5]."
        );
    });

    it("strips out-of-range citation numbers while keeping valid ones", () => {
        const result = validateCitations(
            "Data Center grew [1] and margins expanded [2, 9], ignoring [0].",
            3,
            true
        );

        expect(result.shouldRefuse).toBe(false);
        expect(result.hasInvalidCitations).toBe(true);
        expect(result.citedIndices).toEqual([1, 2]);
        expect(result.sanitizedText).toBe(
            "Data Center grew [1] and margins expanded [2] , ignoring ."
        );
    });

    it("refuses when text contains no valid citations or signals missing evidence", () => {
        const uncited = validateCitations("Uncited claim about guidance.", 3, true);
        expect(uncited.shouldRefuse).toBe(true);
        expect(uncited.sanitizedText).toBe(INSUFFICIENT_EVIDENCE_MESSAGE);

        const explicitMissing = validateCitations(
            "Not found in the provided filings [1].",
            3,
            true
        );
        expect(explicitMissing.shouldRefuse).toBe(true);
        expect(explicitMissing.sanitizedText).toBe(INSUFFICIENT_EVIDENCE_MESSAGE);
    });
});