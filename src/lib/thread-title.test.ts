import { describe, expect, it } from "vitest";
import { deriveThreadTitle, isDefaultThreadTitle } from "./thread-title";

describe("deriveThreadTitle", () => {
  it("takes the first six words of the prompt", () => {
    expect(
      deriveThreadTitle(
        "Summarize key revenue drivers and segment performance from Item 7"
      )
    ).toBe("Summarize key revenue drivers and segment");
  });

  it("keeps short prompts whole and capitalizes the first letter", () => {
    expect(deriveThreadTitle("what is apple's q4 revenue?")).toBe(
      "What is apple's q4 revenue?"
    );
  });

  it("collapses whitespace and strips leading markup characters", () => {
    expect(deriveThreadTitle("  ##   margins   and\ncash flow  ")).toBe(
      "Margins and cash flow"
    );
  });

  it("never ends mid-word when capping long prompts", () => {
    const title = deriveThreadTitle(
      "Compare operating margin, research and development spend, and free cash flow conversion across all three fiscal years reported"
    );
    expect(title.length).toBeLessThanOrEqual(48);
    expect(
      "Compare operating margin, research and development spend, and free cash flow conversion across all three fiscal years reported".startsWith(
        title
      )
    ).toBe(true);
  });

  it("falls back to the default title for empty prompts", () => {
    expect(deriveThreadTitle("   ")).toBe("New Filing Analysis");
  });
});

describe("isDefaultThreadTitle", () => {
  it("recognizes placeholder titles case-insensitively", () => {
    expect(isDefaultThreadTitle("New Filing Analysis")).toBe(true);
    expect(isDefaultThreadTitle(" untitled analysis ")).toBe(true);
    expect(isDefaultThreadTitle("Apple revenue drivers")).toBe(false);
  });
});
