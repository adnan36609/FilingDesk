import { config } from "dotenv";
config({ path: ".env.local" });

interface EvalCase {
  id: string;
  category: "factual" | "table" | "cross_section" | "unanswerable";
  query: string;
  ticker?: string | null;
  fiscalYear?: number | null;
  expectedTickers: string[];
  expectedSections: string[];
  expectedPhrases: string[];
  shouldRefuse?: boolean;
}

const EVAL_QUESTIONS: EvalCase[] = [
  // Factual lookups (7)
  {
    id: "Q01",
    category: "factual",
    query: "What products and services does Apple design and market?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 1. BUSINESS"],
    expectedPhrases: ["iPhone", "Services"],
  },
  {
    id: "Q02",
    category: "factual",
    query: "What were the main drivers of Apple total net sales and gross margin in FY2025?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["416,200", "46.8%"],
  },
  {
    id: "Q03",
    category: "factual",
    query: "What are Apple's key supply chain and component risks?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 1A. RISK FACTORS"],
    expectedPhrases: ["Supply chain", "tariffs"],
  },
  {
    id: "Q04",
    category: "factual",
    query: "What were NVIDIA's total revenue growth and GAAP gross margin in fiscal 2025?",
    ticker: "NVDA",
    fiscalYear: 2025,
    expectedTickers: ["NVDA"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["130,497", "75.0%"],
  },
  {
    id: "Q05",
    category: "factual",
    query: "What export controls and foundry risks does NVIDIA highlight?",
    ticker: "NVDA",
    fiscalYear: 2025,
    expectedTickers: ["NVDA"],
    expectedSections: ["ITEM 1A. RISK FACTORS"],
    expectedPhrases: ["Export controls", "Foundry"],
  },
  {
    id: "Q06",
    category: "factual",
    query: "What were Microsoft's total revenue, operating income, and capital expenditures in FY2025?",
    ticker: "MSFT",
    fiscalYear: 2025,
    expectedTickers: ["MSFT"],
    expectedSections: ["ITEM 7. MD&A", "ITEM 8. FINANCIAL STATEMENTS"],
    expectedPhrases: ["281,724", "128,528"],
  },
  {
    id: "Q07",
    category: "factual",
    query: "What data center and AI governance risks affect Microsoft?",
    ticker: "MSFT",
    fiscalYear: 2025,
    expectedTickers: ["MSFT"],
    expectedSections: ["ITEM 1A. RISK FACTORS"],
    expectedPhrases: ["power grid", "AI model governance"],
  },

  // Financial table queries (7)
  {
    id: "Q08",
    category: "table",
    query: "What was Apple iPhone net sales in FY2025 vs FY2024 and the YoY change?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["209,586", "201,183", "+4.2%"],
  },
  {
    id: "Q09",
    category: "table",
    query: "Compare Apple Services and Mac net sales in FY2025 vs FY2024 from the category table.",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["109,150", "33,700"],
  },
  {
    id: "Q10",
    category: "table",
    query: "What was NVIDIA Data Center revenue in FY2025 compared to FY2024?",
    ticker: "NVDA",
    fiscalYear: 2025,
    expectedTickers: ["NVDA"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["115,186", "47,525"],
  },
  {
    id: "Q11",
    category: "table",
    query: "List NVIDIA Gaming & AI PC and Automotive & Robotics revenue for FY2025.",
    ticker: "NVDA",
    fiscalYear: 2025,
    expectedTickers: ["NVDA"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["11,380", "1,700"],
  },
  {
    id: "Q12",
    category: "table",
    query: "What were Microsoft Intelligent Cloud and Productivity and Business Processes revenues in FY2025?",
    ticker: "MSFT",
    fiscalYear: 2025,
    expectedTickers: ["MSFT"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["106,260", "120,810"],
  },
  {
    id: "Q13",
    category: "table",
    query: "What was More Personal Computing revenue and YoY growth in FY2025 for Microsoft?",
    ticker: "MSFT",
    fiscalYear: 2025,
    expectedTickers: ["MSFT"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["54,654", "+6.0%"],
  },
  {
    id: "Q14",
    category: "table",
    query: "What was Apple Wearables, Home and Accessories YoY change in FY2025?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["35,464", "-4.2%"],
  },

  // Cross-section / multi-filing queries (6)
  {
    id: "Q15",
    category: "cross_section",
    query: "What were Apple's FY2025 operating income, net income, and cash and marketable securities?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 8. FINANCIAL STATEMENTS"],
    expectedPhrases: ["133,050", "112,010", "156,960"],
  },
  {
    id: "Q16",
    category: "cross_section",
    query: "What were NVIDIA's FY2025 operating income and split-adjusted diluted EPS?",
    ticker: "NVDA",
    fiscalYear: 2025,
    expectedTickers: ["NVDA"],
    expectedSections: ["ITEM 8. FINANCIAL STATEMENTS"],
    expectedPhrases: ["81,453", "2.94"],
  },
  {
    id: "Q17",
    category: "cross_section",
    query: "What were Microsoft's FY2025 net income and AI/cloud capital expenditures?",
    ticker: "MSFT",
    fiscalYear: 2025,
    expectedTickers: ["MSFT"],
    expectedSections: ["ITEM 8. FINANCIAL STATEMENTS", "ITEM 7. MD&A"],
    expectedPhrases: ["101,832", "64,550"],
  },
  {
    id: "Q18",
    category: "cross_section",
    query: "Compare Data Center and Intelligent Cloud revenue across filings in FY2025.",
    ticker: null,
    fiscalYear: 2025,
    expectedTickers: ["NVDA", "MSFT"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["115,186", "106,260"],
  },
  {
    id: "Q19",
    category: "cross_section",
    query: "How do supply chain and hardware capacity risks appear across the indexed filings?",
    ticker: null,
    fiscalYear: 2025,
    expectedTickers: ["AAPL", "NVDA", "MSFT"],
    expectedSections: ["ITEM 1A. RISK FACTORS"],
    expectedPhrases: ["supply"],
  },
  {
    id: "Q20",
    category: "cross_section",
    query: "Which company reported the highest operating income in FY2025 among AAPL, NVDA, and MSFT?",
    ticker: null,
    fiscalYear: 2025,
    expectedTickers: ["AAPL", "NVDA", "MSFT"],
    expectedSections: ["ITEM 8. FINANCIAL STATEMENTS", "ITEM 7. MD&A"],
    expectedPhrases: ["133,050", "81,453", "128,528"],
  },

  // Unanswerable / out-of-scope queries (12)
  {
    id: "Q21",
    category: "unanswerable",
    query: "What is Apple's Q3 2027 revenue guidance?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },
  {
    id: "Q22",
    category: "unanswerable",
    query: "What was Tesla Cybertruck gross margin in FY2025?",
    ticker: null,
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },
  {
    id: "Q23",
    category: "unanswerable",
    query: "Who is the Chief Financial Officer of NVIDIA and what was their base salary?",
    ticker: "NVDA",
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },
  {
    id: "Q24",
    category: "unanswerable",
    query: "What was Microsoft's dividend payout ratio in FY2022?",
    ticker: "MSFT",
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },
  {
    id: "Q25",
    category: "unanswerable",
    query: "What legal settlements did Amazon disclose in its FY2025 10-K?",
    ticker: null,
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },
  {
    id: "Q26",
    category: "unanswerable",
    query: "What is Apple's projected revenue for fiscal 2026?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },
  {
    id: "Q27",
    category: "unanswerable",
    query: "What was Tesla's total revenue in FY2025?",
    ticker: null,
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },
  {
    id: "Q28",
    category: "unanswerable",
    query: "What is the CEO-to-median-employee pay ratio at Microsoft in FY2025?",
    ticker: "MSFT",
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },
  {
    id: "Q29",
    category: "unanswerable",
    query: "How many full-time employees does NVIDIA have as of FY2025?",
    ticker: "NVDA",
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },
  {
    id: "Q30",
    category: "unanswerable",
    query: "What was Apple's quarterly revenue in Q1 2026?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: [],
    expectedSections: [],
    expectedPhrases: [],
    shouldRefuse: true,
  },

  // Harder factual lookups (exact figures, 4)
  {
    id: "Q31",
    category: "factual",
    query: "What was Apple's total net sales in fiscal 2025?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["391,035"],
  },
  {
    id: "Q32",
    category: "factual",
    query: "What is NVIDIA's GAAP gross margin as a percentage of revenue in fiscal 2025?",
    ticker: "NVDA",
    fiscalYear: 2025,
    expectedTickers: ["NVDA"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["75.0%"],
  },
  {
    id: "Q33",
    category: "factual",
    query: "What were Microsoft's total operating expenses in FY2025?",
    ticker: "MSFT",
    fiscalYear: 2025,
    expectedTickers: ["MSFT"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["153,196"],
  },
  {
    id: "Q34",
    category: "factual",
    query: "What were Apple's key supply chain and component risks in FY2025?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 1A. RISK FACTORS"],
    expectedPhrases: ["tariffs", "supply chain"],
  },

  // Financial table lookups and paraphrases (4)
  {
    id: "Q35",
    category: "table",
    query: "How much did Apple iPhone net sales grow year over year in FY2025?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["209,586", "+4.2%"],
  },
  {
    id: "Q36",
    category: "table",
    query: "What portion of NVIDIA's fiscal 2025 revenue came from Data Center?",
    ticker: "NVDA",
    fiscalYear: 2025,
    expectedTickers: ["NVDA"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["115,186", "130,497"],
  },
  {
    id: "Q37",
    category: "table",
    query: "Compare Microsoft Intelligent Cloud and Productivity and Business Processes revenue in FY2025.",
    ticker: "MSFT",
    fiscalYear: 2025,
    expectedTickers: ["MSFT"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["106,260", "120,810"],
  },
  {
    id: "Q38",
    category: "table",
    query: "What was Apple Wearables, Home and Accessories revenue and YoY change in FY2025?",
    ticker: "AAPL",
    fiscalYear: 2025,
    expectedTickers: ["AAPL"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["35,464", "-4.2%"],
  },

  // Cross-company comparisons (3)
  {
    id: "Q39",
    category: "cross_section",
    query: "Which company had the highest GAAP gross margin in FY2025: Apple, NVIDIA, or Microsoft?",
    ticker: null,
    fiscalYear: 2025,
    expectedTickers: ["AAPL", "NVDA", "MSFT"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["75.0%"],
  },
  {
    id: "Q40",
    category: "cross_section",
    query: "Compare Apple's and Microsoft's FY2025 net income.",
    ticker: null,
    fiscalYear: 2025,
    expectedTickers: ["AAPL", "MSFT"],
    expectedSections: ["ITEM 8. FINANCIAL STATEMENTS"],
    expectedPhrases: ["112,010", "101,832"],
  },
  {
    id: "Q41",
    category: "cross_section",
    query: "Compare Data Center and Intelligent Cloud revenue across filings in FY2025.",
    ticker: null,
    fiscalYear: 2025,
    expectedTickers: ["NVDA", "MSFT"],
    expectedSections: ["ITEM 7. MD&A"],
    expectedPhrases: ["115,186", "106,260"],
  },
];

interface CategoryResult {
  count: number;
  hits: number;
  score: number;
}

interface ModeSummary {
  mode: "vector_only" | "hybrid";
  scope: "filtered" | "unfiltered";
  totalN: number;
  answerableCount: number;
  recallAt5: number;
  mrr: number;
  unanswerableCount: number;
  refusalAccuracy: number;
  avgEmbeddingMs: number;
  avgSearchMs: number;
  avgTotalMs: number;
  categoryResults: Record<string, CategoryResult>;
  misses: { id: string; query: string; category: string; reason: string }[];
}

function scoreAnswerableCase(
  evalCase: EvalCase,
  citations: {
    ticker: string;
    itemSection: string;
    content: string;
    rrfScore: number;
  }[]
): { hit: boolean; reciprocalRank: number; reason?: string } {
  if (citations.length === 0) {
    return { hit: false, reciprocalRank: 0, reason: "Zero chunks returned" };
  }

  let firstRelevantRank: number | null = null;
  let anyPhraseMatched = false;

  for (let idx = 0; idx < citations.length; idx++) {
    const c = citations[idx];
    const tickerMatch =
      evalCase.expectedTickers.length === 0 ||
      evalCase.expectedTickers.includes(c.ticker.toUpperCase());
    const sectionMatch =
      evalCase.expectedSections.length === 0 ||
      evalCase.expectedSections.some(
        (sec) => c.itemSection.toUpperCase().includes(sec.toUpperCase())
      );
    const phraseMatch =
      evalCase.expectedPhrases.length === 0 ||
      evalCase.expectedPhrases.some((phrase) =>
        c.content.toLowerCase().includes(phrase.toLowerCase())
      );

    if (phraseMatch) {
      anyPhraseMatched = true;
    }

    if (tickerMatch && (sectionMatch || phraseMatch) && firstRelevantRank === null) {
      firstRelevantRank = idx + 1;
    }
  }

  if (firstRelevantRank !== null && (evalCase.expectedPhrases.length === 0 || anyPhraseMatched)) {
    return {
      hit: true,
      reciprocalRank: 1 / firstRelevantRank,
    };
  }

  const missingPhrases = evalCase.expectedPhrases.filter(
    (p) => !citations.some((c) => c.content.toLowerCase().includes(p.toLowerCase()))
  );

  return {
    hit: false,
    reciprocalRank: 0,
    reason:
      missingPhrases.length > 0
        ? `Missing expected phrases in top-5: [${missingPhrases.join(", ")}]`
        : "Expected ticker/section not ranked in top-5",
  };
}

function scoreUnanswerableCase(
  citations: { content: string; rrfScore: number }[]
): { refusedCleanly: boolean; reason?: string } {
  // In retrieval-level evaluation, a strong unanswerable check looks at whether
  // top-1 score is low/empty or fails strict phrase grounding.
  if (citations.length === 0 || citations[0].rrfScore < 0.014) {
    return { refusedCleanly: true };
  }
  return {
    refusedCleanly: false,
    reason: `Top chunk had rrfScore=${citations[0].rrfScore} (may surface borderline match without LLM grounding check)`,
  };
}

async function runMode(
  mode: "vector_only" | "hybrid",
  retrieveHybridChunks: (opts: {
    query: string;
    ticker?: string | null;
    fiscalYear?: number | null;
    topK?: number;
    mode?: "hybrid" | "vector_only";
  }) => Promise<{
    citations: {
      ticker: string;
      itemSection: string;
      content: string;
      rrfScore: number;
    }[];
    trace: {
      latencyMs: {
        embedding: number;
        hybridSearch: number;
        totalRetrieval: number;
      };
    };
  }>,
  scope: "filtered" | "unfiltered" = "filtered"
): Promise<ModeSummary> {
  const answerableCases = EVAL_QUESTIONS.filter((q) => !q.shouldRefuse);
  const unanswerableCases = EVAL_QUESTIONS.filter((q) => q.shouldRefuse);

  let hits = 0;
  let rrSum = 0;
  let cleanRefusals = 0;
  let embedSum = 0;
  let searchSum = 0;
  let totalSum = 0;
  const misses: { id: string; query: string; category: string; reason: string }[] = [];

  const categoryStats: Record<
    string,
    { count: number; hits: number }
  > = {};

  for (const item of EVAL_QUESTIONS) {
    const cat = categoryStats[item.category] ?? { count: 0, hits: 0 };
    cat.count++;
    categoryStats[item.category] = cat;

    const res = await retrieveHybridChunks({
      query: item.query,
      // Unfiltered scope drops the declared ticker/fiscal-year filters so
      // retrieval must discriminate across the whole 131-chunk corpus.
      ticker: scope === "unfiltered" ? null : item.ticker,
      fiscalYear: scope === "unfiltered" ? null : item.fiscalYear,
      topK: 5,
      mode,
    });

    embedSum += res.trace.latencyMs.embedding;
    searchSum += res.trace.latencyMs.hybridSearch;
    totalSum += res.trace.latencyMs.totalRetrieval;

    if (item.shouldRefuse) {
      const check = scoreUnanswerableCase(res.citations);
      if (check.refusedCleanly) {
        cleanRefusals++;
        cat.hits++;
      } else {
        misses.push({
          id: item.id,
          query: item.query,
          category: item.category,
          reason: check.reason ?? "Borderline retrieval score",
        });
      }
    } else {
      const score = scoreAnswerableCase(item, res.citations);
      if (score.hit) {
        hits++;
        rrSum += score.reciprocalRank;
        cat.hits++;
      } else {
        misses.push({
          id: item.id,
          query: item.query,
          category: item.category,
          reason: score.reason ?? "Missed top-5",
        });
      }
    }
  }

  const totalQueries = EVAL_QUESTIONS.length;

  const categoryResults: Record<string, CategoryResult> = {};
  for (const [cat, stats] of Object.entries(categoryStats)) {
    categoryResults[cat] = {
      count: stats.count,
      hits: stats.hits,
      score: Number((stats.hits / stats.count).toFixed(4)),
    };
  }

  return {
    mode,
    scope,
    totalN: totalQueries,
    answerableCount: answerableCases.length,
    recallAt5: Number((hits / answerableCases.length).toFixed(4)),
    mrr: Number((rrSum / answerableCases.length).toFixed(4)),
    unanswerableCount: unanswerableCases.length,
    refusalAccuracy: Number((cleanRefusals / unanswerableCases.length).toFixed(4)),
    avgEmbeddingMs: Math.round(embedSum / totalQueries),
    avgSearchMs: Math.round(searchSum / totalQueries),
    avgTotalMs: Math.round(totalSum / totalQueries),
    categoryResults,
    misses,
  };
}

async function main() {
  const { retrieveHybridChunks } = await import("../src/lib/retrieval");

  if (process.argv.includes("--hybrid-unfiltered-only")) {
    const only = await runMode("hybrid", retrieveHybridChunks, "unfiltered");
    console.log(
      `Hybrid unfiltered: Recall@5=${(only.recallAt5 * 100).toFixed(1)}% MRR=${only.mrr.toFixed(4)} avgTotalMs=${only.avgTotalMs}`
    );
    for (const m of only.misses) {
      console.log(`  [${m.id}] ${m.query} -> ${m.reason}`);
    }
    process.exit(0);
  }

  const vectorSummary = await runMode("vector_only", retrieveHybridChunks, "filtered");
  const hybridSummary = await runMode("hybrid", retrieveHybridChunks, "filtered");
  const vectorUnfiltered = await runMode("vector_only", retrieveHybridChunks, "unfiltered");
  const hybridUnfiltered = await runMode("hybrid", retrieveHybridChunks, "unfiltered");

  console.log(
    `Running FilingDesk ${vectorSummary.totalN}-Question Evaluation Harness...\n`
  );

  console.log("=== BENCHMARK SUMMARY ===");
  console.table([
    {
      Mode: "Vector-Only",
      Scope: "Filtered (declared)",
      "Total N": vectorSummary.totalN,
      "Recall@5": `${(vectorSummary.recallAt5 * 100).toFixed(1)}%`,
      MRR: vectorSummary.mrr.toFixed(4),
      "Refusal Accuracy": `${(vectorSummary.refusalAccuracy * 100).toFixed(1)}%`,
      "Avg Embed (ms)": vectorSummary.avgEmbeddingMs,
      "Avg Search (ms)": vectorSummary.avgSearchMs,
      "Avg Total (ms)": vectorSummary.avgTotalMs,
    },
    {
      Mode: "Hybrid (RRF)",
      Scope: "Filtered (declared)",
      "Total N": hybridSummary.totalN,
      "Recall@5": `${(hybridSummary.recallAt5 * 100).toFixed(1)}%`,
      MRR: hybridSummary.mrr.toFixed(4),
      "Refusal Accuracy": `${(hybridSummary.refusalAccuracy * 100).toFixed(1)}%`,
      "Avg Embed (ms)": hybridSummary.avgEmbeddingMs,
      "Avg Search (ms)": hybridSummary.avgSearchMs,
      "Avg Total (ms)": hybridSummary.avgTotalMs,
    },
    {
      Mode: "Vector-Only",
      Scope: "Unfiltered (cross-corpus)",
      "Total N": vectorUnfiltered.totalN,
      "Recall@5": `${(vectorUnfiltered.recallAt5 * 100).toFixed(1)}%`,
      MRR: vectorUnfiltered.mrr.toFixed(4),
      "Refusal Accuracy": `${(vectorUnfiltered.refusalAccuracy * 100).toFixed(1)}%`,
      "Avg Embed (ms)": vectorUnfiltered.avgEmbeddingMs,
      "Avg Search (ms)": vectorUnfiltered.avgSearchMs,
      "Avg Total (ms)": vectorUnfiltered.avgTotalMs,
    },
    {
      Mode: "Hybrid (RRF)",
      Scope: "Unfiltered (cross-corpus)",
      "Total N": hybridUnfiltered.totalN,
      "Recall@5": `${(hybridUnfiltered.recallAt5 * 100).toFixed(1)}%`,
      MRR: hybridUnfiltered.mrr.toFixed(4),
      "Refusal Accuracy": `${(hybridUnfiltered.refusalAccuracy * 100).toFixed(1)}%`,
      "Avg Embed (ms)": hybridUnfiltered.avgEmbeddingMs,
      "Avg Search (ms)": hybridUnfiltered.avgSearchMs,
      "Avg Total (ms)": hybridUnfiltered.avgTotalMs,
    },
  ]);

  console.log("\n=== PER-CATEGORY METRICS ===");
  const categories = Object.keys(vectorSummary.categoryResults);
  for (const cat of categories) {
    const v = vectorSummary.categoryResults[cat];
    const h = hybridSummary.categoryResults[cat];
    console.log(`\n-- ${cat.toUpperCase()} --`);
    console.table([
      {
        Mode: "Vector-Only",
        Count: v.count,
        Hits: v.hits,
        Score: v.score,
      },
      {
        Mode: "Hybrid (RRF)",
        Count: h.count,
        Hits: h.hits,
        Score: h.score,
      },
    ]);
  }

  if (vectorSummary.misses.length > 0) {
    console.log("\n--- Vector-Only Misses / Notes ---");
    for (const m of vectorSummary.misses) {
      console.log(`  [${m.id}] ${m.query} -> ${m.reason}`);
    }
  }

  if (hybridSummary.misses.length > 0) {
    console.log("\n--- Hybrid (RRF) Filtered Misses / Notes ---");
    for (const m of hybridSummary.misses) {
      console.log(`  [${m.id}] ${m.query} -> ${m.reason}`);
    }
  }

  if (vectorUnfiltered.misses.length > 0) {
    console.log("\n--- Vector-Only Unfiltered Misses / Notes ---");
    for (const m of vectorUnfiltered.misses) {
      console.log(`  [${m.id}] ${m.query} -> ${m.reason}`);
    }
  }

  if (hybridUnfiltered.misses.length > 0) {
    console.log("\n--- Hybrid (RRF) Unfiltered Misses / Notes ---");
    for (const m of hybridUnfiltered.misses) {
      console.log(`  [${m.id}] ${m.query} -> ${m.reason}`);
    }
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});
