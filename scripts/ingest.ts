import { config } from "dotenv";
config({ path: ".env.local" });

import fs from "node:fs/promises";
import path from "node:path";
import { eq, and } from "drizzle-orm";

const FILINGS_DIR = path.join(process.cwd(), "data", "filings");
const BATCH_SIZE = 4;
const BASE_DELAY_MS = 1200;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function parseFilenameMetadata(filename: string) {
  const base = path.parse(filename).name;
  const parts = base.split("_");
  if (parts.length < 3) {
    throw new Error(
      `Invalid filename "${filename}". Expected format: TICKER_YEAR_Company_Name.md (e.g., AAPL_2025_Apple_Inc.md)`
    );
  }

  const ticker = parts[0].toUpperCase();
  const fiscalYear = Number(parts[1]);
  const companyName = parts.slice(2).join(" ");

  if (!Number.isInteger(fiscalYear)) {
    throw new Error(`Invalid fiscal year in filename "${filename}"`);
  }

  return { ticker, fiscalYear, companyName };
}

async function main() {
  const [{ db }, { documents, chunks }, { chunkFiling }, { embedDocumentBatch }] =
    await Promise.all([
      import("../src/db"),
      import("../src/db/schema"),
      import("../src/lib/chunker"),
      import("../src/lib/gemini"),
    ]);

  const MIN_BATCH_DELAY_MS = 15_000;
  const MAX_RETRIES = 8;

  async function embedWithRetry(texts: string[]): Promise<number[][]> {
    const estTokens = texts.reduce((sum, t) => sum + Math.ceil(t.length / 4), 0);
    // Keep average burn well under 30k TPM (~25s per ~10k est tokens)
    const pacedDelayMs = Math.max(
      MIN_BATCH_DELAY_MS,
      Math.ceil((estTokens / 30_000) * 65_000)
    );

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const result = await embedDocumentBatch(texts);
        await sleep(pacedDelayMs);
        return result;
      } catch (err: unknown) {
        const status =
          (err as { status?: number })?.status ??
          (err as { error?: { code?: number } })?.error?.code;
        const msg = err instanceof Error ? err.message : String(err);
        const isRateLimit =
          status === 429 ||
          msg.includes("429") ||
          msg.includes("RESOURCE_EXHAUSTED");

        if (!isRateLimit || attempt === MAX_RETRIES) {
          throw err;
        }

        const backoffMs =
          Math.max(40_000, attempt * 12_000) + Math.floor(Math.random() * 2_500);
        console.log(
          `\n  [Rate Limit 429] Attempt ${attempt}/${MAX_RETRIES}. Waiting ${Math.round(backoffMs / 1000)}s...`
        );
        await sleep(backoffMs);
      }
    }
    throw new Error("Exceeded embedding retries");
  }

  async function ingestFile(filename: string) {
    const filePath = path.join(FILINGS_DIR, filename);
    const { ticker, fiscalYear, companyName } = parseFilenameMetadata(filename);
    const rawContent = await fs.readFile(filePath, "utf-8");

    console.log(`\n Parsing ${ticker} FY${fiscalYear} (${companyName})...`);
    const parsedChunks = chunkFiling({
      ticker,
      fiscalYear,
      markdown: rawContent,
    });

    console.log(
      `   Created ${parsedChunks.length} table-aware chunks (${parsedChunks.filter((c) => c.hasTable).length
      } with tables)`
    );

    const existing = await db.query.documents.findFirst({
      where: and(
        eq(documents.ticker, ticker),
        eq(documents.fiscalYear, fiscalYear),
        eq(documents.filingType, "10-K")
      ),
    });

    if (existing) {
      console.log(`   Replacing previous index for ${ticker} FY${fiscalYear}...`);
      await db.delete(documents).where(eq(documents.id, existing.id));
    }

    const [doc] = await db
      .insert(documents)
      .values({
        ticker,
        companyName,
        filingType: "10-K",
        fiscalYear,
        sourceFile: filename,
        chunkCount: parsedChunks.length,
        status: "processing",
      })
      .returning();

    for (let i = 0; i < parsedChunks.length; i += BATCH_SIZE) {
      const batch = parsedChunks.slice(i, i + BATCH_SIZE);
      const embeddings = await embedWithRetry(batch.map((c) => c.content));

      await db.insert(chunks).values(
        batch.map((c, idx) => ({
          documentId: doc.id,
          ticker: c.ticker,
          fiscalYear: c.fiscalYear,
          itemSection: c.itemSection,
          chunkIndex: c.chunkIndex,
          headerPrefix: c.headerPrefix,
          content: c.content,
          hasTable: c.hasTable,
          tokenEstimate: c.tokenEstimate,
          embedding: embeddings[idx],
        }))
      );

      const done = Math.min(i + BATCH_SIZE, parsedChunks.length);
      process.stdout.write(`\r   Embedded & stored ${done}/${parsedChunks.length} chunks`);
      await sleep(BASE_DELAY_MS);
    }

    await db
      .update(documents)
      .set({ status: "indexed" })
      .where(eq(documents.id, doc.id));

    console.log(`\n Completed ${ticker} FY${fiscalYear}`);
  }

  await fs.mkdir(FILINGS_DIR, { recursive: true });
  const files = (await fs.readdir(FILINGS_DIR)).filter(
    (f) => f.endsWith(".md") || f.endsWith(".txt")
  );

  if (files.length === 0) {
    console.log(
      `No filings found in ${FILINGS_DIR}.\nAdd files named like AAPL_2025_Apple_Inc.md and re-run: npx tsx scripts/ingest.ts`
    );
    return;
  }

  for (const file of files) {
    await ingestFile(file);
  }

  console.log("\n All filings indexed.");
}

main().catch((err) => {
  console.error("\n Ingestion failed:", err);
  process.exit(1);
});