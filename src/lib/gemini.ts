import { GoogleGenAI } from "@google/genai";

if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is missing in environment variables");
}

export const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export const EMBEDDING_MODEL = "gemini-embedding-001";
export const GENERATION_MODEL = "gemini-3.5-flash-lite";
export const EMBEDDING_DIMS = 768;

export async function embedQuery(text: string): Promise<number[]> {
    const res = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: text,
        config: {
            taskType: "RETRIEVAL_QUERY",
            outputDimensionality: EMBEDDING_DIMS,
        },
    });

    const values = res.embeddings?.[0]?.values;
    if (!values || values.length !== EMBEDDING_DIMS) {
        throw new Error(
            `Expected ${EMBEDDING_DIMS}-dim query embedding, got ${values?.length ?? 0}`
        );
    }
    return values;
}

export async function embedDocumentBatch(texts: string[]): Promise<number[][]> {
    const res = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: texts,
        config: {
            taskType: "RETRIEVAL_DOCUMENT",
            outputDimensionality: EMBEDDING_DIMS,
        },
    });

    if (!res.embeddings || res.embeddings.length !== texts.length) {
        throw new Error(
            `Expected ${texts.length} embeddings, got ${res.embeddings?.length ?? 0}`
        );
    }

    return res.embeddings.map((e, idx) => {
        if (!e.values || e.values.length !== EMBEDDING_DIMS) {
            throw new Error(`Invalid embedding vector at batch index ${idx}`);
        }
        return e.values;
    });
}