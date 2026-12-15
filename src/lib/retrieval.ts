import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { CitationSnapshot, RetrievalTraceSnapshot } from "@/types/rag";
import { embedQuery } from "./gemini";
import { buildFtsQuery } from "./fts-query";

export interface RetrievalOptions {
  query: string;
  ticker?: string | null;
  fiscalYear?: number | null;
  topK?: number;
  rrfK?: number;
  mode?: "hybrid" | "vector_only";
}

export interface RetrievalResult {
  citations: CitationSnapshot[];
  trace: RetrievalTraceSnapshot;
  hasEvidence: boolean;
}

type CandidateRow = {
  [key: string]: unknown;
  id: string;
  documentId: string;
  ticker: string;
  companyName: string;
  fiscalYear: number;
  filingType: string;
  itemSection: string;
  chunkIndex: number;
  content: string;
  vectorRank: number | null;
  ftsRank: number | null;
  rrfScore: number;
};

type NeighborRow = {
  [key: string]: unknown;
  documentId: string;
  chunkIndex: number;
  content: string;
};

function extractRows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  if (result && typeof result === "object" && "rows" in result && Array.isArray((result as { rows: unknown }).rows)) {
    return (result as { rows: T[] }).rows;
  }
  return [];
}

export async function retrieveHybridChunks(
  options: RetrievalOptions
): Promise<RetrievalResult> {
  const {
    query,
    ticker = null,
    fiscalYear = null,
    topK = 5,
    rrfK = 60,
    mode = "hybrid",
  } = options;

  const t0 = performance.now();
  const queryEmbedding = await embedQuery(query);
  const tEmbed = performance.now();

  const vectorLiteral = `[${queryEmbedding.join(",")}]`;
  const isHybrid = mode === "hybrid";
  // OR over normalized content tokens: natural-language questions must not
  // fail FTS entirely when one conversational word is absent from a chunk.
  const ftsQuery = buildFtsQuery(query);

  /**
   * Vector index plan note (documented honestly; not tunable without a live DB):
   *
   * The query below uses CTEs (`filtered_chunks`, `vec_ranked`, `fts_ranked`,
   * `fused`). On a small indexed corpus the Postgres planner may choose a
   * sequential scan over the filtered chunks rather than the `pgvector` HNSW
   * index, because:
   *   - `ROW_NUMBER() OVER (ORDER BY embedding <=> ...)` ranks every row in
   *     `filtered_chunks`, which can force materialization of the filtered set
   *     before ranking — preventing the HNSW nearest-neighbor shortcut.
   *   - The ticker/fiscalYear `WHERE` filter lives in `filtered_chunks`; whether
   *     the planner pushes it into an index scan depends on corpus size and
   *     statistics.
   *
   * The README qualification mirrors this: the HNSW index exists on
   * `chunks(embedding)` and is usable for `ORDER BY embedding <=> ? LIMIT k`,
   * but its actual selection is planner/data-dependent and should be verified
   * with `EXPLAIN ANALYZE` against the production corpus.
   */

  const filterClauses = [sql`1 = 1`];
  if (ticker && ticker !== "ALL") {
    filterClauses.push(sql`c.ticker = ${ticker.toUpperCase()}`);
  }
  if (fiscalYear && !Number.isNaN(fiscalYear)) {
    filterClauses.push(sql`c.fiscal_year = ${fiscalYear}`);
  }
  const whereSql = sql.join(filterClauses, sql` AND `);

  const rawRows = await db.execute<CandidateRow>(sql`
    WITH filtered_chunks AS (
      SELECT
        c.id,
        c.document_id AS "documentId",
        c.ticker,
        d.company_name AS "companyName",
        c.fiscal_year AS "fiscalYear",
        d.filing_type AS "filingType",
        c.item_section AS "itemSection",
        c.chunk_index AS "chunkIndex",
        c.content,
        c.embedding,
        c.search_vector
      FROM chunks c
      INNER JOIN documents d ON d.id = c.document_id
      WHERE ${whereSql}
    ),
    vec_ranked AS (
      SELECT
        id,
        ROW_NUMBER() OVER (ORDER BY embedding <=> ${vectorLiteral}::vector) AS vec_rank
      FROM filtered_chunks
      ORDER BY embedding <=> ${vectorLiteral}::vector
      LIMIT 20
    ),
    fts_ranked AS (
      SELECT
        id,
        ROW_NUMBER() OVER (
          ORDER BY ts_rank_cd(search_vector, to_tsquery('english', ${ftsQuery})) DESC
        ) AS fts_rank
      FROM filtered_chunks
      WHERE ${isHybrid ? sql`search_vector @@ to_tsquery('english', ${ftsQuery})` : sql`FALSE`}
      ORDER BY ts_rank_cd(search_vector, to_tsquery('english', ${ftsQuery})) DESC
      LIMIT 50
    ),
    fused AS (
      SELECT
        fc.id,
        fc."documentId",
        fc.ticker,
        fc."companyName",
        fc."fiscalYear",
        fc."filingType",
        fc."itemSection",
        fc."chunkIndex",
        fc.content,
        vr.vec_rank::int AS "vectorRank",
        ${isHybrid ? sql`fr.fts_rank::int` : sql`NULL::int`} AS "ftsRank",
        (
          CASE WHEN vr.vec_rank IS NOT NULL
            THEN 1.0 / (${rrfK} + vr.vec_rank)
            ELSE 0.0
          END
          +
          ${isHybrid
      // Weighted RRF: the lexical term is a weak prior (0.05x), calibrated
      // on the 41-case harness. At 1.0x the FTS term degraded unfiltered
      // cross-corpus MRR to 0.49 (near-duplicate FY2026 chunks outranked
      // correct FY2025 chunks on keyword density); at 0.05x hybrid matches
      // vector-only unfiltered (Recall@5 96.8%, MRR 0.9516) while still
      // flipping adjacent vector ranks when FTS evidence disagrees.
      ? sql`CASE WHEN fr.fts_rank IS NOT NULL THEN 0.05 * 1.0 / (${rrfK} + fr.fts_rank) ELSE 0.0 END`
      : sql`0.0`
    }
        )::float AS "rrfScore"
      FROM filtered_chunks fc
      LEFT JOIN vec_ranked vr ON vr.id = fc.id
      LEFT JOIN fts_ranked fr ON fr.id = fc.id
      WHERE vr.id IS NOT NULL ${isHybrid ? sql`OR fr.id IS NOT NULL` : sql``}
    )
    SELECT
      id,
      "documentId",
      ticker,
      "companyName",
      "fiscalYear",
      "filingType",
      "itemSection",
      "chunkIndex",
      content,
      "vectorRank",
      "ftsRank",
      "rrfScore"
    FROM fused
    ORDER BY "rrfScore" DESC
    LIMIT ${topK};
  `);

  const tSearch = performance.now();
  const candidates = extractRows<CandidateRow>(rawRows);

  const citations: CitationSnapshot[] = [];
  const neighborContentByKey = new Map<string, string>();

  if (candidates.length > 0) {
    // Batch all prev/next neighbor lookups into a single query instead of
    // one query per candidate (eliminates the previous N+1 pattern).
    const neighborKeys = candidates.flatMap((item) => [
      { documentId: item.documentId, chunkIndex: item.chunkIndex - 1 },
      { documentId: item.documentId, chunkIndex: item.chunkIndex + 1 },
    ]);

    const neighborsRaw = await db.execute<NeighborRow>(sql`
      SELECT
        document_id AS "documentId",
        chunk_index AS "chunkIndex",
        content
      FROM chunks
      WHERE (document_id, chunk_index) IN (${sql.join(
        neighborKeys.map(
          (k) => sql`(${k.documentId}::uuid, ${k.chunkIndex})`
        ),
        sql`, `
      )})
    `);

    const neighborList = extractRows<NeighborRow>(neighborsRaw);
    for (const row of neighborList) {
      neighborContentByKey.set(`${row.documentId}:${row.chunkIndex}`, row.content);
    }
  }

  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    const prevContent =
      neighborContentByKey.get(`${item.documentId}:${item.chunkIndex - 1}`) ??
      null;
    const nextContent =
      neighborContentByKey.get(`${item.documentId}:${item.chunkIndex + 1}`) ??
      null;

    citations.push({
      citationNumber: i + 1,
      chunkId: item.id,
      documentId: item.documentId,
      ticker: item.ticker,
      companyName: item.companyName,
      fiscalYear: item.fiscalYear,
      filingType: item.filingType,
      itemSection: item.itemSection,
      chunkIndex: item.chunkIndex,
      content: item.content,
      prevContent: prevContent,
      nextContent: nextContent,
      vectorRank: item.vectorRank,
      ftsRank: item.ftsRank,
      rrfScore: Number(item.rrfScore.toFixed(6)),
    });
  }

  const hasEvidence = citations.length > 0 && citations[0].rrfScore > 0;

  const trace: RetrievalTraceSnapshot = {
    query,
    filters: { ticker, fiscalYear },
    latencyMs: {
      embedding: Math.round(tEmbed - t0),
      hybridSearch: Math.round(tSearch - tEmbed),
      totalRetrieval: Math.round(tSearch - t0),
    },
    candidateCount: citations.length,
    insufficientEvidence: !hasEvidence,
  };

  return { citations, trace, hasEvidence };
}