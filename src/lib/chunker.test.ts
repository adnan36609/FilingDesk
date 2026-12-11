import { describe, expect, it } from "vitest";
import { chunkFiling, splitIntoSections } from "@/lib/chunker";

describe("chunkFiling", () => {
  it("splits into Item sections and preserves sequential chunkIndex", () => {
    const coverPrefix = "A".repeat(120) + " introductory overview.";
    const markdown = [
      coverPrefix,
      "## ITEM 1A. RISK FACTORS",
      "Supply chain and export controls may affect hardware shipments.",
      "## ITEM 7. MD&A",
      "Total revenue increased year-over-year across core segments.",
    ].join("\n\n");

    const sections = splitIntoSections(markdown);
    expect(sections.map((s) => s.itemSection)).toEqual([
      "Cover & Executive Overview",
      "ITEM 1A. RISK FACTORS",
      "ITEM 7. MD&A",
    ]);

    const chunks = chunkFiling({
      ticker: "nvda",
      fiscalYear: 2026,
      markdown,
    });

    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks[0].ticker).toBe("NVDA");
    expect(chunks[0].fiscalYear).toBe(2026);
    expect(chunks.map((c) => c.chunkIndex)).toEqual(
      chunks.map((_, idx) => idx)
    );
    expect(chunks.every((c) => c.tokenEstimate > 0)).toBe(true);
  });

  it("marks markdown table chunks with hasTable and repeats headers when splitting oversized tables", () => {
    const rows = Array.from({ length: 18 }, (_, i) =>
      `| Segment_${i + 1} | $${(i + 1) * 1200}M | +${(i + 1) * 2}% |`
    );
    const tableMarkdown = [
      "## ITEM 8. FINANCIAL STATEMENTS",
      "| Segment | Revenue | YoY |",
      "| --- | --- | --- |",
      ...rows,
    ].join("\n");

    const chunks = chunkFiling({
      ticker: "MSFT",
      fiscalYear: 2026,
      markdown: tableMarkdown,
      targetChars: 300,
      maxTableChars: 420,
    });

    const tableChunks = chunks.filter((c) => c.hasTable);
    expect(tableChunks.length).toBeGreaterThan(1);
    for (const tc of tableChunks) {
      expect(tc.content).toContain("| Segment | Revenue | YoY |");
      expect(tc.content).toContain("| --- | --- | --- |");
    }
  });
});