export interface ParsedChunk {
    ticker: string;
    fiscalYear: number;
    itemSection: string;
    chunkIndex: number;
    headerPrefix: string;
    content: string;
    hasTable: boolean;
    tokenEstimate: number;
}

interface SectionBlock {
    itemSection: string;
    rawText: string;
}

const ITEM_HEADING_REGEX =
    /^(?:#{1,3}\s*)?(ITEM\s+\d+[A-Z]?\s*[\.\:\-\u2014]?\s*[^\n]{0,100})$/gim;

function estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
}

export function splitIntoSections(markdown: string): SectionBlock[] {
    const normalized = markdown.replace(/\r\n/g, "\n").trim();
    const matches = [...normalized.matchAll(ITEM_HEADING_REGEX)];

    if (matches.length === 0) {
        return [{ itemSection: "General Filing Content", rawText: normalized }];
    }

    const sections: SectionBlock[] = [];

    if (matches[0].index && matches[0].index > 100) {
        sections.push({
            itemSection: "Cover & Executive Overview",
            rawText: normalized.slice(0, matches[0].index).trim(),
        });
    }

    for (let i = 0; i < matches.length; i++) {
        const start = matches[i].index!;
        const end = i + 1 < matches.length ? matches[i + 1].index! : normalized.length;
        const heading = matches[i][1].replace(/\s+/g, " ").trim();
        const body = normalized.slice(start + matches[i][0].length, end).trim();

        if (body.length > 0) {
            sections.push({
                itemSection: heading,
                rawText: body,
            });
        }
    }

    return sections;
}

function splitPreservingTables(
    text: string
): { text: string; isTable: boolean }[] {
    const lines = text.split("\n");
    const blocks: { text: string; isTable: boolean }[] = [];

    let currentParagraph: string[] = [];
    let currentTable: string[] = [];

    const flushParagraph = () => {
        const joined = currentParagraph.join("\n").trim();
        if (joined) blocks.push({ text: joined, isTable: false });
        currentParagraph = [];
    };

    const flushTable = () => {
        const joined = currentTable.join("\n").trim();
        if (joined) blocks.push({ text: joined, isTable: true });
        currentTable = [];
    };

    for (const line of lines) {
        const trimmed = line.trim();
        const looksLikeTableRow =
            trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.length > 2;

        if (looksLikeTableRow) {
            if (currentParagraph.length > 0) flushParagraph();
            currentTable.push(line);
        } else {
            if (currentTable.length > 0) flushTable();
            if (trimmed === "") {
                flushParagraph();
            } else {
                currentParagraph.push(line);
            }
        }
    }

    flushTable();
    flushParagraph();
    return blocks;
}

function splitOversizedTable(tableText: string, maxTableChars: number): string[] {
    if (tableText.length <= maxTableChars) {
        return [tableText];
    }

    const rows = tableText
        .split("\n")
        .map((r) => r.trim())
        .filter(Boolean);

    if (rows.length < 4) {
        return [tableText];
    }

    const isSeparatorRow = /^\|[\s:\-|]+\|$/.test(rows[1]);
    const headerLines = isSeparatorRow ? [rows[0], rows[1]] : [rows[0]];
    const dataRows = rows.slice(headerLines.length);
    const headerBlock = headerLines.join("\n");

    const subTables: string[] = [];
    let currentRows: string[] = [...headerLines];
    let currentLen = headerBlock.length;

    for (const row of dataRows) {
        if (
            currentRows.length > headerLines.length &&
            currentLen + row.length + 1 > maxTableChars
        ) {
            subTables.push(currentRows.join("\n"));
            currentRows = [...headerLines, row];
            currentLen = headerBlock.length + row.length + 1;
        } else {
            currentRows.push(row);
            currentLen += row.length + 1;
        }
    }

    if (currentRows.length > headerLines.length) {
        subTables.push(currentRows.join("\n"));
    }

    return subTables.length > 0 ? subTables : [tableText];
}

export function chunkFiling(params: {
    ticker: string;
    fiscalYear: number;
    markdown: string;
    targetChars?: number;
    overlapChars?: number;
    maxTableChars?: number;
}): ParsedChunk[] {
    const {
        ticker,
        fiscalYear,
        markdown,
        targetChars = 1800,
        overlapChars = 220,
        maxTableChars = 3200,
    } = params;

    const sections = splitIntoSections(markdown);
    const chunks: ParsedChunk[] = [];
    let globalIndex = 0;

    for (const section of sections) {
        const headerPrefix = `[${ticker.toUpperCase()} | FY${fiscalYear} | ${section.itemSection}]`;
        const blocks = splitPreservingTables(section.rawText);

        let buffer: string[] = [];
        let bufferLen = 0;
        let bufferHasTable = false;

        const emitChunk = () => {
            const body = buffer.join("\n\n").trim();
            if (!body) return;

            const fullContent = `${headerPrefix}\n${body}`;
            chunks.push({
                ticker: ticker.toUpperCase(),
                fiscalYear,
                itemSection: section.itemSection,
                chunkIndex: globalIndex++,
                headerPrefix,
                content: fullContent,
                hasTable: bufferHasTable,
                tokenEstimate: estimateTokens(fullContent),
            });

            const lastBlock = buffer[buffer.length - 1] ?? "";
            if (!lastBlock.trim().startsWith("|") && lastBlock.length > 0) {
                const tail = lastBlock.slice(-overlapChars).trim();
                buffer = tail ? [tail] : [];
                bufferLen = tail.length;
            } else {
                buffer = [];
                bufferLen = 0;
            }
            bufferHasTable = false;
        };

        for (const block of blocks) {
            if (block.isTable && block.text.length >= targetChars) {
                if (bufferLen > 0) emitChunk();

                const tableParts = splitOversizedTable(block.text, maxTableChars);
                for (const part of tableParts) {
                    buffer = [part];
                    bufferLen = part.length;
                    bufferHasTable = true;
                    emitChunk();
                }
                continue;
            }

            if (bufferLen > 0 && bufferLen + block.text.length > targetChars) {
                emitChunk();
            }

            buffer.push(block.text);
            bufferLen += block.text.length;
            if (block.isTable) bufferHasTable = true;
        }

        if (bufferLen > 0) {
            emitChunk();
        }
    }

    return chunks;
}