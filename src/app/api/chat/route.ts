import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chats, messages } from "@/db/schema";
import { getSessionUser } from "@/lib/session";
import { clientIp, rateLimitResponse, writeRateLimiter } from "@/lib/rateLimit";
import { ai, GENERATION_MODEL } from "@/lib/gemini";
import { retrieveHybridChunks } from "@/lib/retrieval";
import {
    INSUFFICIENT_EVIDENCE_MESSAGE,
    validateCitations,
} from "@/lib/citations";
import {
    buildConversationalResponse,
    classifyConversational,
} from "@/lib/greetings";
import { ChatRequestSchema, formatValidationError } from "@/lib/validation";
import { deriveThreadTitle, isDefaultThreadTitle } from "@/lib/thread-title";
import type { StreamEvent } from "@/types/rag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sanitizeStreamChunk(piece: string, maxCitations: number): string {
    return piece.replace(/\[(\d+)\]/g, (match, numStr) => {
        const n = Number(numStr);
        return Number.isInteger(n) && n >= 1 && n <= maxCitations ? match : "";
    });
}

export async function POST(req: NextRequest) {
    const ip = clientIp(req);
    const limit = writeRateLimiter.check(ip);
    if (!limit.allowed) {
        return rateLimitResponse(limit);
    }

    let body: unknown;
    try {
        body = await req.json();
    } catch {
        return new Response(JSON.stringify({ error: "Invalid request body" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
        });
    }

    const result = ChatRequestSchema.safeParse(body);
    if (!result.success) {
        return new Response(JSON.stringify(formatValidationError(result.error)), {
            status: 400,
            headers: { "Content-Type": "application/json" },
        });
    }

    const { query, chatId, ticker, fiscalYear } = result.data;

    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
            const sendEvent = (event: StreamEvent | Record<string, unknown>) => {
                controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
            };

            try {
                const { user: sessionUser } = await getSessionUser(req);
                const activeUserId = sessionUser.id;

                let activeChatId = chatId;
                if (!activeChatId) {
                    const [createdChat] = await db
                        .insert(chats)
                        .values({
                            userId: activeUserId,
                            title: deriveThreadTitle(query),
                            filterTicker: ticker ?? null,
                            filterFiscalYear: fiscalYear ?? null,
                        })
                        .returning();
                    activeChatId = createdChat.id;
                } else {
                    const existingChat = await db.query.chats.findFirst({
                        where: and(
                            eq(chats.id, activeChatId),
                            eq(chats.userId, activeUserId)
                        ),
                    });

                    if (!existingChat) {
                        const [createdChat] = await db
                            .insert(chats)
                            .values({
                                userId: activeUserId,
                                title: deriveThreadTitle(query),
                                filterTicker: ticker ?? null,
                                filterFiscalYear: fiscalYear ?? null,
                            })
                            .returning();
                        activeChatId = createdChat.id;
                    } else {
                        await db
                            .update(chats)
                            .set({
                                updatedAt: new Date(),
                                filterTicker: ticker ?? null,
                                filterFiscalYear: fiscalYear ?? null,
                                ...(isDefaultThreadTitle(existingChat.title)
                                    ? { title: deriveThreadTitle(query) }
                                    : {}),
                            })
                            .where(
                                and(eq(chats.id, activeChatId), eq(chats.userId, activeUserId))
                            );
                    }
                }

                await db.insert(messages).values({
                    chatId: activeChatId,
                    role: "user",
                    content: query,
                });

                // Conversational greetings / thanks: reply helpfully without
                // running retrieval or tripping the insufficient-evidence refusal.
                const conversationalKind = classifyConversational(query);
                if (conversationalKind) {
                    const responseText =
                        buildConversationalResponse(conversationalKind);

                    sendEvent({
                        type: "citations",
                        citations: [],
                        insufficientEvidence: false,
                    });

                    const [savedGreeting] = await db
                        .insert(messages)
                        .values({
                            chatId: activeChatId,
                            role: "assistant",
                            content: responseText,
                            insufficientEvidence: false,
                            citations: [],
                            retrievalTrace: null,
                        })
                        .returning();

                    sendEvent({
                        type: "token",
                        delta: responseText,
                    });
                    sendEvent({
                        type: "done",
                        chatId: activeChatId,
                        messageId: savedGreeting.id,
                        finalText: responseText,
                        insufficientEvidence: false,
                        citations: [],
                    });
                    controller.close();
                    return;
                }

                sendEvent({
                    type: "status",
                    step: "retrieving_hybrid",
                    message: "Retrieving hybrid chunks...",
                });

                const { citations, trace, hasEvidence } = await retrieveHybridChunks({
                    query,
                    ticker: ticker,
                    fiscalYear: fiscalYear,
                    topK: 5,
                    mode: "hybrid",
                });

                if (!hasEvidence) {
                    const refusedTrace = {
                        ...trace,
                        insufficientEvidence: true,
                    };

                    sendEvent({
                        type: "citations",
                        citations: [],
                        trace: refusedTrace,
                        insufficientEvidence: true,
                    });

                    const [savedRefusal] = await db
                        .insert(messages)
                        .values({
                            chatId: activeChatId,
                            role: "assistant",
                            content: INSUFFICIENT_EVIDENCE_MESSAGE,
                            insufficientEvidence: true,
                            citations: [],
                            retrievalTrace: refusedTrace,
                        })
                        .returning();

                    sendEvent({
                        type: "token",
                        delta: INSUFFICIENT_EVIDENCE_MESSAGE,
                    });
                    sendEvent({
                        type: "done",
                        chatId: activeChatId,
                        messageId: savedRefusal.id,
                        finalText: INSUFFICIENT_EVIDENCE_MESSAGE,
                        insufficientEvidence: true,
                        citations: [],
                        trace: refusedTrace,
                    });
                    controller.close();
                    return;
                }

                sendEvent({
                    type: "status",
                    step: "streaming_answer",
                    message: "Synthesizing grounded answer...",
                });

                const contextBlock = citations
                    .map(
                        (c) =>
                            `[${c.citationNumber}] Source: ${c.ticker} ${c.filingType} FY${c.fiscalYear} | ${c.itemSection}\n${c.content}`
                    )
                    .join("\n\n---\n\n");

                const systemInstruction = [
                    "You are FilingDesk, a strict financial filing research copilot.",
                    "Answer ONLY using facts explicitly supported by the numbered source passages [1]..[N] below.",
                    "Cite every factual claim inline using [1], [2], etc. matching the passage numbers.",
                    "Always format multiple citations as separate brackets like [1] [2], never grouped like [1, 2].",
                    "Never invent numbers, tickers, fiscal years, or citations outside [1]..[N].",
                    `If the passages do not contain enough evidence to answer accurately, respond strictly with: "${INSUFFICIENT_EVIDENCE_MESSAGE}"`,
                ].join("\n");

                const geminiStream = await ai.models.generateContentStream({
                    model: GENERATION_MODEL,
                    contents: [
                        {
                            role: "user",
                            parts: [
                                {
                                    text: `PASSAGES:\n${contextBlock}\n\nANALYST QUESTION:\n${query}`,
                                },
                            ],
                        },
                    ],
                    config: {
                        systemInstruction,
                        temperature: 0.1,
                    },
                });

                let fullDraft = "";
                for await (const chunk of geminiStream) {
                    const piece = chunk.text ?? "";
                    if (!piece) continue;
                    fullDraft += piece;

                    const safeDelta = sanitizeStreamChunk(piece, citations.length);
                    if (safeDelta) {
                        sendEvent({
                            type: "token",
                            delta: safeDelta,
                        });
                    }
                }

                sendEvent({
                    type: "status",
                    step: "verifying_citations",
                    message: "Verifying citations...",
                });

                const validation = validateCitations(
                    fullDraft,
                    citations.length,
                    hasEvidence
                );

                const finalCitations = validation.shouldRefuse
                    ? []
                    : citations.filter((c) =>
                        validation.citedIndices.includes(c.citationNumber)
                    );

                const finalTrace = {
                    ...trace,
                    insufficientEvidence: validation.shouldRefuse,
                };

                sendEvent({
                    type: "citations",
                    citations: finalCitations,
                    trace: finalTrace,
                    insufficientEvidence: validation.shouldRefuse,
                });

                const [savedAssistant] = await db
                    .insert(messages)
                    .values({
                        chatId: activeChatId,
                        role: "assistant",
                        content: validation.sanitizedText,
                        insufficientEvidence: validation.shouldRefuse,
                        citations: finalCitations,
                        retrievalTrace: finalTrace,
                    })
                    .returning();

                sendEvent({
                    type: "done",
                    chatId: activeChatId,
                    messageId: savedAssistant.id,
                    finalText: validation.sanitizedText,
                    insufficientEvidence: validation.shouldRefuse,
                    citations: finalCitations,
                    trace: finalTrace,
                });

                controller.close();
            } catch (err: unknown) {
                // Never leak raw internal errors (SQL, driver params, UUIDs,
                // provider payloads) to the client — log server-side and
                // send a clean, user-safe message over the stream.
                console.error("POST /api/chat stream error:", err);
                sendEvent({
                    type: "error",
                    message:
                        "Something went wrong while answering. Please try again.",
                });
                controller.close();
            }
        },
    });

    return new Response(stream, {
        headers: {
            "Content-Type": "application/x-ndjson; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
        },
    });
}