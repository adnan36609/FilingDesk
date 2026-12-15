import { describe, expect, it } from "vitest";
import { buildFtsQuery } from "./fts-query";

describe("buildFtsQuery", () => {
  it("OR-combines meaningful tokens from a natural-language question", () => {
    const query = buildFtsQuery(
      "What drove Apple's total net sales growth in FY2025?"
    );
    // Conversational/stopwords removed; content tokens OR'd, never AND'd.
    expect(query).not.toContain("&");
    expect(query.split(" | ")).toEqual([
      "drove",
      "apple",
      "total",
      "net",
      "sales",
      "growth",
      "fy2025",
      "fy",
      "2025",
    ]);
  });

  it("splits year figures out of blended tokens like fy2025", () => {
    const query = buildFtsQuery("Microsoft Intelligent Cloud revenue in FY2025");
    expect(query).toContain("2025");
    expect(query).toContain("fy2025");
  });

  it("keeps exact financial figures and acronyms as searchable tokens", () => {
    const query = buildFtsQuery("What was NVIDIA GAAP gross margin 75.0% in fiscal 2025?");
    expect(query).toContain("nvidia");
    expect(query).toContain("gaap");
    expect(query).toContain("75");
    expect(query).toContain("0");
    expect(query).toContain("2025");
  });

  it("strips punctuation and deduplicates tokens", () => {
    const query = buildFtsQuery("Revenue — revenue, REVENUE! (revenue?)");
    expect(query).toBe("revenue");
  });

  it("produces a valid tsquery-shaped string (no stray punctuation)", () => {
    const query = buildFtsQuery(
      "How much did Apple iPhone net sales grow YoY in FY2025 vs FY2024?"
    );
    expect(query).toMatch(/^[a-z0-9]+( \| [a-z0-9]+)*$/);
    expect(query).toContain("iphone");
    expect(query).toContain("fy2024");
  });

  it("falls back to all tokens when everything is a stopword", () => {
    expect(buildFtsQuery("What is it?")).toBe("what | is | it");
  });

  it("returns empty string for tokenless input", () => {
    expect(buildFtsQuery("??? !!!")).toBe("");
    expect(buildFtsQuery("")).toBe("");
  });
});
