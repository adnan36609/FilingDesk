import fs from "node:fs";
import path from "node:path";

const USER_AGENT =
    process.env.SEC_USER_AGENT || "FilingDeskResearch adnan.filingdesk@example.com";

const TARGETS = [
    { ticker: "AAPL", cik: "0000320193", fallbackName: "Apple Inc" },
    { ticker: "MSFT", cik: "0000789019", fallbackName: "Microsoft Corp" },
    { ticker: "NVDA", cik: "0001045810", fallbackName: "NVIDIA Corp" },
];

const OUTPUT_DIR = path.join(process.cwd(), "data", "filings");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function secFetch(url: string): Promise<Response> {
    await sleep(200);
    const res = await fetch(url, {
        headers: {
            "User-Agent": USER_AGENT,
            Accept: "application/json, text/html, */*",
        },
    });
    if (!res.ok) {
        throw new Error(`SEC EDGAR HTTP ${res.status} for ${url}`);
    }
    return res;
}

function decodeEntities(text: string): string {
    return text
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&#8212;|&mdash;/gi, "—")
        .replace(/&#8211;|&ndash;/gi, "–")
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function stripTags(html: string): string {
    return decodeEntities(html.replace(/<[^>]+>/g, " "))
        .replace(/\s+/g, " ")
        .trim();
}

function htmlTableToMarkdown(tableHtml: string): string {
    const rowMatches = tableHtml.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    const rows: string[][] = [];

    for (const rowHtml of rowMatches) {
        const cellMatches = rowHtml.match(/<(td|th)[\s\S]*?<\/\1>/gi) || [];
        const cells = cellMatches
            .map((c) => stripTags(c).replace(/\|/g, "\\|"))
            .filter((c, idx, arr) => !(c === "" && arr.every((x) => x === "")));

        const compact = cells.filter(
            (c, i) => c !== "" || (i > 0 && cells[i - 1] !== "")
        );
        if (compact.some((c) => c.length > 0)) {
            rows.push(compact);
        }
    }

    if (rows.length < 2) return "";

    const colCount = Math.max(...rows.map((r) => r.length));
    if (colCount < 2) return "";

    const normalized = rows.map((r) => {
        const padded = [...r];
        while (padded.length < colCount) padded.push("");
        return padded.slice(0, colCount);
    });

    const header = `| ${normalized[0].join(" | ")} |`;
    const separator = `| ${normalized[0].map(() => "---").join(" | ")} |`;
    const body = normalized
        .slice(1)
        .map((r) => `| ${r.join(" | ")} |`)
        .join("\n");

    return `\n\n${header}\n${separator}\n${body}\n\n`;
}

function edgarHtmlToStructuredMarkdown(rawHtml: string): string {
    let cleaned = rawHtml
        .replace(/<ix:header[\s\S]*?<\/ix:header>/gi, "")
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "");

    cleaned = cleaned.replace(/<table[\s\S]*?<\/table>/gi, (tableHtml) =>
        htmlTableToMarkdown(tableHtml)
    );

    cleaned = cleaned
        .replace(/<\/(p|div|h1|h2|h3|h4|li|section|article)>/gi, "\n\n")
        .replace(/<br\s*\/?>/gi, "\n");

    const plain = decodeEntities(cleaned.replace(/<[^>]+>/g, " "));

    const lines = plain
        .split("\n")
        .map((l) =>
            l.trim().startsWith("|") ? l.trim() : l.replace(/\s+/g, " ").trim()
        )
        .filter(Boolean);

    const formatted = lines.map((line) => {
        if (
            /^Item\s+(1A|1B|1C|1|2|3|4|5|6|7A|7|8|9A|9B|9C|9|10|11|12|13|14|15)\b[.\-:–—]?\s+/i.test(
                line
            ) &&
            line.length < 140
        ) {
            return `\n## ${line}\n`;
        }
        return line;
    });

    const fullText = formatted.join("\n");
    const item1Match = fullText.search(/\n## Item 1\b/i);
    const bodyText = item1Match > 0 ? fullText.slice(item1Match) : fullText;

    return bodyText.slice(0, 180_000).trim();
}

async function fetchLatest10K(target: (typeof TARGETS)[number]) {
    console.log(
        `\n Fetching SEC submissions for ${target.ticker} (CIK ${target.cik})...`
    );
    const subRes = await secFetch(
        `https://data.sec.gov/submissions/CIK${target.cik}.json`
    );
    const subJson = await subRes.json();

    const recent = subJson.filings?.recent;
    if (!recent?.form) {
        throw new Error(`No recent filings found for ${target.ticker}`);
    }

    const idx = recent.form.findIndex((f: string) => f === "10-K");
    if (idx === -1) {
        throw new Error(`No 10-K found in recent filings for ${target.ticker}`);
    }

    const accessionNumber: string = recent.accessionNumber[idx];
    const primaryDocument: string = recent.primaryDocument[idx];
    const reportDate: string = recent.reportDate[idx] || recent.filingDate[idx];
    const fiscalYear = Number(reportDate.slice(0, 4));
    const companyName = (subJson.name || target.fallbackName)
        .replace(/[.,]/g, "")
        .replace(/\s+/g, "_");

    const accessionNoDashes = accessionNumber.replace(/-/g, "");
    const cikNumeric = String(Number(target.cik));
    const docUrl = `https://www.sec.gov/Archives/edgar/data/${cikNumeric}/${accessionNoDashes}/${primaryDocument}`;

    console.log(
        ` Downloading ${target.ticker} FY${fiscalYear} 10-K (${accessionNumber})...`
    );
    const docRes = await secFetch(docUrl);
    const rawHtml = await docRes.text();

    const markdownBody = edgarHtmlToStructuredMarkdown(rawHtml);
    const header = [
        `# ${subJson.name || target.fallbackName} (${target.ticker}) — Form 10-K (FY${fiscalYear})`,
        `- **Period End Date:** ${reportDate}`,
        `- **Accession Number:** ${accessionNumber}`,
        `- **Source:** SEC EDGAR (${docUrl})`,
        "",
        markdownBody,
    ].join("\n");

    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    const fileName = `${target.ticker}_${fiscalYear}_${companyName}.md`;
    const filePath = path.join(OUTPUT_DIR, fileName);
    fs.writeFileSync(filePath, header, "utf8");

    console.log(
        ` Saved ${fileName} (${Math.round(header.length / 1024)} KB)`
    );
}

async function main() {
    for (const target of TARGETS) {
        await fetchLatest10K(target);
    }
    console.log("\n SEC EDGAR 10-K download complete.");
}

main().catch((err) => {
    console.error(" EDGAR fetch failed:", err);
    process.exit(1);
});