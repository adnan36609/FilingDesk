import type { CitationSnapshot, RetrievalTraceSnapshot } from "@/db/schema";

export type { CitationSnapshot, RetrievalTraceSnapshot };

export type StreamStatusStep =
    | "retrieving_hybrid"
    | "verifying_citations"
    | "streaming_answer";

export interface StreamEvent {
    type: "status" | "citations" | "token" | "done" | "error";
    step?: StreamStatusStep;
    message?: string;
    citations?: CitationSnapshot[];
    trace?: RetrievalTraceSnapshot;
    insufficientEvidence?: boolean;
    delta?: string;
    finalText?: string;
    chatId?: string;
    messageId?: string;
}