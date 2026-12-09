import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  customType,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

/**
 * Custom Postgres `tsvector` column type for Drizzle ORM
 */
export const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

/**
 * Custom `pgvector` 768-dimension column type (matches gemini-embedding-001 outputDimensionality: 768)
 */
export const vector768 = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return "vector(768)";
  },
  toDriver(value: number[]): string {
    return `[${value.join(",")}]`;
  },
  fromDriver(value: string): number[] {
    return value
      .slice(1, -1)
      .split(",")
      .map((n) => Number(n));
  },
});

/**
 * Shared JSONB types persisted on assistant messages
 */
export interface CitationSnapshot {
  citationNumber: number; // [1], [2], ...
  chunkId: string;
  documentId: string;
  ticker: string;
  companyName: string;
  fiscalYear: number;
  filingType: string;
  itemSection: string;
  chunkIndex: number;
  content: string;
  prevContent?: string | null;
  nextContent?: string | null;
  vectorRank: number | null;
  ftsRank: number | null;
  rrfScore: number;
}

export interface RetrievalTraceSnapshot {
  query: string;
  filters: {
    ticker?: string | null;
    fiscalYear?: number | null;
  };
  latencyMs: {
    embedding: number;
    hybridSearch: number;
    totalRetrieval: number;
  };
  candidateCount: number;
  insufficientEvidence: boolean;
}

/**
 * 1. USERS
 */
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: text("role").notNull().default("Equity Research Analyst"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * 2. DOCUMENTS (SEC 10-K Filings)
 */
export const documents = pgTable(
  "documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticker: text("ticker").notNull(), // e.g., "AAPL", "MSFT", "NVDA"
    companyName: text("company_name").notNull(), // e.g., "Apple Inc."
    filingType: text("filing_type").notNull().default("10-K"),
    fiscalYear: integer("fiscal_year").notNull(), // e.g., 2025
    periodEndDate: text("period_end_date"), // e.g., "2025-09-27"
    sourceFile: text("source_file").notNull(),
    chunkCount: integer("chunk_count").notNull().default(0),
    status: text("status").notNull().default("indexed"), // "indexed" | "processing" | "failed"
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("documents_ticker_year_type_idx").on(
      table.ticker,
      table.fiscalYear,
      table.filingType
    ),
    index("documents_ticker_idx").on(table.ticker),
    index("documents_fiscal_year_idx").on(table.fiscalYear),
  ]
);

/**
 * 3. CHUNKS (Table-aware sections with 768d pgvector + tsvector FTS)
 */
export const chunks = pgTable(
  "chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    ticker: text("ticker").notNull(),
    fiscalYear: integer("fiscal_year").notNull(),
    itemSection: text("item_section").notNull(), // e.g., "Item 7 - MD&A"
    chunkIndex: integer("chunk_index").notNull(),
    headerPrefix: text("header_prefix").notNull(), // "[AAPL | FY2025 | Item 7 - MD&A]"
    content: text("content").notNull(),
    hasTable: boolean("has_table").notNull().default(false),
    tokenEstimate: integer("token_estimate").notNull().default(0),
    embedding: vector768("embedding").notNull(),
    // Populated automatically by Postgres GENERATED ALWAYS AS trigger/column
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      sql`to_tsvector('english', coalesce(header_prefix, '') || ' ' || coalesce(content, ''))`
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("chunks_document_id_idx").on(table.documentId),
    index("chunks_doc_chunk_order_idx").on(table.documentId, table.chunkIndex),
    index("chunks_ticker_year_idx").on(table.ticker, table.fiscalYear),
    index("chunks_embedding_hnsw_idx")
      .using("hnsw", table.embedding.op("vector_cosine_ops")),
    index("chunks_search_vector_gin_idx")
      .using("gin", table.searchVector),
  ]
);

/**
 * 4. CHATS (Analyst Workstation Threads)
 */
export const chats = pgTable(
  "chats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("New Filing Analysis"),
    filterTicker: text("filter_ticker"), // nullable = All Tickers
    filterFiscalYear: integer("filter_fiscal_year"), // nullable = All Years
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("chats_user_updated_idx").on(table.userId, table.updatedAt)]
);

/**
 * 5. MESSAGES (Grounded Answers + Persisted Citations & RRF Trace)
 */
export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chatId: uuid("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // "user" | "assistant"
    content: text("content").notNull(),
    insufficientEvidence: boolean("insufficient_evidence").notNull().default(false),
    citations: jsonb("citations").$type<CitationSnapshot[]>().default([]).notNull(),
    retrievalTrace: jsonb("retrieval_trace").$type<RetrievalTraceSnapshot | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("messages_chat_created_idx").on(table.chatId, table.createdAt)]
);

/**
 * Drizzle Relations
 */
export const usersRelations = relations(users, ({ many }) => ({
  chats: many(chats),
}));

export const documentsRelations = relations(documents, ({ many }) => ({
  chunks: many(chunks),
}));

export const chunksRelations = relations(chunks, ({ one }) => ({
  document: one(documents, {
    fields: [chunks.documentId],
    references: [documents.id],
  }),
}));

export const chatsRelations = relations(chats, ({ one, many }) => ({
  user: one(users, {
    fields: [chats.userId],
    references: [users.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  chat: one(chats, {
    fields: [messages.chatId],
    references: [chats.id],
  }),
}));