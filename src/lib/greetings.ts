/**
 * Conversational greeting / acknowledgement handling.
 *
 * Simple greetings ("hello", "hi") and thanks ("thank you") should get a
 * concise, helpful reply explaining how to query the indexed 10-K filings —
 * without running hybrid retrieval and without tripping the
 * "insufficient grounded evidence" refusal (citation validation) reserved
 * for substantive queries.
 */

export type ConversationalKind = "greeting" | "thanks" | "ack";

const GREETING_PHRASES = new Set([
    "hello",
    "hi",
    "hey",
    "hello there",
    "hi there",
    "hey there",
    "good morning",
    "good afternoon",
    "good evening",
    "good morning there",
    "good afternoon there",
    "good evening there",
]);

const THANKS_PHRASES = new Set([
    "thanks",
    "thank you",
    "thankyou",
    "thank you so much",
    "thanks so much",
    "thx",
]);

const ACK_PHRASES = new Set([
    "sounds good",
    "sound good",
    "sounds great",
    "ok",
    "okay",
    "ok thanks",
    "okay thanks",
    "got it",
    "great",
    "perfect",
    "nice",
    "cool",
    "awesome",
    "excellent",
    "understood",
    "noted",
    "makes sense",
    "all good",
    "no problem",
    "sure",
    "definitely",
    "absolutely",
]);

/**
 * Normalize a user message for conversational matching: lowercase, strip
 * punctuation, collapse whitespace, trim.
 */
export function normalizeConversationalText(input: string): string {
    return input
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * Classify a message as a pure greeting / acknowledgement, or null when it
 * carries substantive content (which must go through retrieval + grounding).
 */
export function classifyConversational(input: string): ConversationalKind | null {
    const normalized = normalizeConversationalText(input);
    if (!normalized) return null;
    if (GREETING_PHRASES.has(normalized)) return "greeting";
    if (THANKS_PHRASES.has(normalized)) return "thanks";
    if (ACK_PHRASES.has(normalized)) return "ack";
    return null;
}

export function buildConversationalResponse(kind: ConversationalKind): string {
    if (kind === "thanks") {
        return "You're welcome! Ask me anything about the indexed SEC Form 10-K filings — revenue drivers, margins, risk factors, or specific table figures. Use the ticker and fiscal-year filters above to scope a query, for example: \"What drove Microsoft's Intelligent Cloud revenue growth in FY2025?\"";
    }
    if (kind === "ack") {
        return "Sounds good — ask me anything about the indexed SEC Form 10-K filings: revenue drivers, margins, risk factors, or specific table figures. Use the ticker and fiscal-year filters above to scope a query, for example: \"What were Apple's key revenue drivers in FY2025?\"";
    }
    return "Hello! FilingDesk answers questions grounded in indexed SEC Form 10-K filings. Try asking about revenue drivers, margins, risk factors, or specific table figures — and use the ticker / fiscal-year filters above to narrow the search. For example: \"What were Apple's key revenue drivers in FY2025?\"";
}
