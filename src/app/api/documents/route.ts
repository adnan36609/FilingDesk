import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { documents } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const docs = await db
            .select()
            .from(documents)
            .orderBy(desc(documents.fiscalYear), desc(documents.createdAt));

        return NextResponse.json({ documents: docs });
    } catch (err) {
        console.error("GET /api/documents error:", err);
        return NextResponse.json(
            { error: "Failed to fetch indexed filings" },
            { status: 500 }
        );
    }
}