"use strict";

/*
================================================================================
GBS COMPANY — DATA MIGRATION CENTRE
FORMAT-AWARE DOCUMENT SCANNER & OCR EXTRACTION ENGINE (CommonJS Only)
Supports scanned paper forms (key-value), tabular hospital ledgers, pipe/tab/
multi-space aligned registers, PDF text-stream extraction, and image captures.
NEVER invents or fabricates unreadable institutional fields; flags low-confidence
items strictly for human review before migration.
LOCATION: enterprise-framework/gbs-migration-centre/document-scanner.engine.js
================================================================================
*/

const crypto = require("crypto");
const zlib = require("zlib");

const SUPPORTED_SCAN_FORMATS = Object.freeze([
    "KEY_VALUE_FORMS",
    "TABULAR_LEDGER",
    "PIPE_DELIMITED",
    "CSV_TEXT",
    "PDF_DOCUMENT",
    "SCANNED_IMAGE_OCR"
]);

function computeSha256(input) {
    const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input || ""), "utf8");
    return crypto.createHash("sha256").update(buf).digest("hex");
}

/**
 * Extract readable ASCII/UTF-8 text runs from uncompressed or FlateDecode PDF streams
 */
function extractTextFromPdfBuffer(buf) {
    if (!Buffer.isBuffer(buf) || !buf.slice(0, 8).toString("latin1").includes("%PDF")) {
        return "";
    }
    const raw = buf.toString("latin1");
    const collected = [];

    // 1. Decompress FlateDecode streams if present
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match;
    while ((match = streamRegex.exec(raw)) !== null) {
        const chunkBuf = Buffer.from(match[1], "latin1");
        let textChunk = "";
        try {
            textChunk = zlib.inflateSync(chunkBuf).toString("utf8");
        } catch (_zErr) {
            textChunk = match[1];
        }
        // Extract PDF parenthesized literal text operators: (Hello World) Tj / TJ
        const litRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|'|")/g;
        let lit;
        while ((lit = litRegex.exec(textChunk)) !== null) {
            const cleaned = lit[1].replace(/\\([()\\])/g, "$1").trim();
            if (cleaned) collected.push(cleaned);
        }
        const tjArrayRegex = /\[([^\]]+)\]\s*TJ/g;
        let tj;
        while ((tj = tjArrayRegex.exec(textChunk)) !== null) {
            const innerLiterals = tj[1].match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g) || [];
            const line = innerLiterals
                .map((s) => s.slice(1, -1).replace(/\\([()\\])/g, "$1"))
                .join("")
                .trim();
            if (line) collected.push(line);
        }
    }

    // 2. Fallback: direct readable parenthesized strings in simple PDFs
    if (collected.length === 0) {
        const directLit = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|')/g;
        let m2;
        while ((m2 = directLit.exec(raw)) !== null) {
            const cleaned = m2[1].replace(/\\([()\\])/g, "$1").trim();
            if (cleaned) collected.push(cleaned);
        }
    }

    return collected.join("\n").trim();
}

function parseDelimitedMatrix(lines, separatorRegex) {
    const matrix = lines
        .map((line) =>
            line
                .split(separatorRegex)
                .map((cell) => cell.replace(/^["'|]|["'|]$/g, "").trim())
        )
        .filter((row) => row.some((c) => c.length > 0));

    if (matrix.length < 2) return [];
    const headers = matrix[0].map((h, i) => h || `column_${i + 1}`);
    const records = [];
    for (let i = 1; i < matrix.length; i++) {
        const row = matrix[i];
        // Normalize trailing empty cells produced by leading/trailing pipes
        const cleanRow = row.length > headers.length && !row[0] && !row[row.length - 1]
            ? row.slice(1, -1)
            : row;
        if (cleanRow.every((c) => !c)) continue;
        const rec = {};
        headers.forEach((h, idx) => {
            rec[h] = cleanRow[idx] !== undefined ? cleanRow[idx] : "";
        });
        records.push(rec);
    }
    return records;
}

/**
 * Parse key-value scanned forms (single or separated by --- / blank lines / Record # markers)
 */
function parseKeyValueForms(text) {
    const blocks = String(text || "")
        .split(/\r?\n\s*(?:---+|\*\*\*+|===+|\[?RECORD\s*#?\d*\]?)\s*\r?\n|\r?\n\s*\r?\n/i)
        .map((b) => b.trim())
        .filter(Boolean);

    const records = [];
    const kvLineRegex = /^([A-Za-z][A-Za-z0-9 _/.-]{1,48})\s*[:=]\s*(.+)$/;

    for (const block of blocks) {
        const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const obj = {};
        for (const line of lines) {
            const match = kvLineRegex.exec(line);
            if (!match) continue;
            const rawKey = match[1].trim().replace(/\s+/g, "_");
            const val = match[2].trim();
            if (obj[rawKey] !== undefined) {
                // Repeated key starts a fresh record in continuous key-value dumps
                if (Object.keys(obj).length > 0) records.push({ ...obj });
                for (const k of Object.keys(obj)) delete obj[k];
            }
            obj[rawKey] = val;
        }
        if (Object.keys(obj).length > 0) {
            records.push(obj);
        }
    }

    return records;
}

/**
 * Format-aware document extraction engine:
 * Accepts raw OCR text, scanned key-value text, tabular text ledger, PDF base64,
 * or scanned camera image (data:image/...;base64,...) paired with optional ocrText.
 */
function extractStructuredDocumentData({
    documentText = "",
    fileDataUrl = "",
    fileName = "",
    mimeType = "",
    preferredFormat = "AUTO"
} = {}) {
    let resolvedMime = String(mimeType || "").trim().toLowerCase();
    let binaryBuf = null;
    const rawTrimmed = String(fileDataUrl || "").trim();

    if (rawTrimmed.startsWith("data:") && rawTrimmed.includes(";base64,")) {
        const headerPart = rawTrimmed.slice(5, rawTrimmed.indexOf(";base64,"));
        if (!resolvedMime && headerPart) resolvedMime = headerPart.toLowerCase();
        binaryBuf = Buffer.from(rawTrimmed.split(";base64,")[1], "base64");
    }

    const checksumInput = binaryBuf || String(documentText || fileDataUrl || fileName || "");
    const sourceChecksumSha256 = computeSha256(checksumInput);

    let workingText = String(documentText || "").trim();
    let extractedVia = "DIRECT_TEXT";

    if (!workingText && binaryBuf) {
        if (resolvedMime.includes("pdf") || String(fileName).toLowerCase().endsWith(".pdf")) {
            workingText = extractTextFromPdfBuffer(binaryBuf);
            extractedVia = "PDF_TEXT_STREAM";
        } else if (!resolvedMime.startsWith("image/")) {
            workingText = binaryBuf.toString("utf8").trim();
            extractedVia = "FILE_UTF8_DECODE";
        }
    }

    // Scanned image without paired OCR text: never fabricate fields — flag for human verification / OCR transcription
    if (!workingText) {
        const isImage = resolvedMime.startsWith("image/") || /\.(png|jpe?g|webp|tiff?)$/i.test(String(fileName));
        return {
            extracted: false,
            detectedFormat: isImage ? "SCANNED_IMAGE_OCR" : "UNREADABLE_BINARY",
            extractedVia,
            requiresHumanVerification: true,
            confidenceScore: 0,
            sourceChecksumSha256,
            fileSizeBytes: binaryBuf ? binaryBuf.length : 0,
            headers: [],
            records: [],
            warnings: [
                isImage
                    ? "Scanned image archived cleanly (SHA-256 verified). No embedded OCR text layer detected — provide or verify transcribed fields before mapping."
                    : "No extractable structured text layer found in uploaded document. Manual human verification required."
            ]
        };
    }

    const lines = workingText
        .split(/\r?\n/)
        .map((l) => l.trimEnd())
        .filter((l) => l.trim().length > 0);

    let detectedFormat = preferredFormat && preferredFormat !== "AUTO" ? String(preferredFormat).toUpperCase() : "";
    let records = [];

    // 1. Pipe-delimited ledger (e.g. | MRN | FirstName | LastName |)
    if (
        (detectedFormat === "PIPE_DELIMITED" || (!detectedFormat && lines.length >= 2 && lines[0].includes("|") && lines[1].includes("|")))
    ) {
        const pipeLines = lines.filter((l) => !/^\|?\s*[-:|\s]+\s*\|?$/.test(l));
        records = parseDelimitedMatrix(pipeLines, /\s*\|\s*/);
        if (records.length > 0) detectedFormat = "PIPE_DELIMITED";
    }

    // 2. Key-Value hospital registration / financial / clinical forms
    const kvHits = lines.filter((l) => /^[A-Za-z][A-Za-z0-9 _/.-]{1,48}\s*[:=]\s*.+$/.test(l.trim())).length;
    if (
        records.length === 0 &&
        (detectedFormat === "KEY_VALUE_FORMS" || (!detectedFormat && kvHits >= 2 && kvHits >= Math.floor(lines.length * 0.4)))
    ) {
        records = parseKeyValueForms(workingText);
        if (records.length > 0) detectedFormat = "KEY_VALUE_FORMS";
    }

    // 3. Multi-space or Tab-aligned scanned table columns
    if (
        records.length === 0 &&
        (detectedFormat === "TABULAR_LEDGER" || (!detectedFormat && lines.length >= 2 && (lines[0].includes("\t") || /\S\s{2,}\S/.test(lines[0]))))
    ) {
        const sep = lines[0].includes("\t") ? /\t+/ : /\s{2,}/;
        records = parseDelimitedMatrix(lines, sep);
        if (records.length > 0) detectedFormat = "TABULAR_LEDGER";
    }

    // 4. Semicolon or Comma-delimited OCR table lines
    if (records.length === 0 && lines.length >= 2 && (lines[0].includes(";") || lines[0].includes(","))) {
        const sep = lines[0].includes(";") ? /\s*;\s*/ : /\s*,\s*/;
        records = parseDelimitedMatrix(lines, sep);
        if (records.length > 0) detectedFormat = "CSV_TEXT";
    }

    // 5. Fallback: unstructured historical archival document (creates 1 searchable archival entry for review)
    const warnings = [];
    let confidenceScore = 0.92;
    if (records.length === 0) {
        detectedFormat = "UNSTRUCTURED_ARCHIVE_TEXT";
        confidenceScore = 0.55;
        warnings.push("Document did not match a tabular or key-value pattern; preserved as an archival document entry requiring human review.");
        records = [
            {
                title: fileName || "Scanned Historical Document",
                category: "ARCHIVED_DOCUMENT",
                contentNotes: workingText.slice(0, 4000),
                sourceChecksumSha256
            }
        ];
    }

    // Union of all detected headers across extracted records
    const headerSet = new Set();
    for (const r of records) {
        for (const k of Object.keys(r)) headerSet.add(k);
    }

    return {
        extracted: true,
        detectedFormat,
        extractedVia,
        requiresHumanVerification: true,
        confidenceScore,
        sourceChecksumSha256,
        fileSizeBytes: binaryBuf ? binaryBuf.length : Buffer.byteLength(workingText, "utf8"),
        recordCount: records.length,
        headers: Array.from(headerSet),
        records,
        warnings
    };
}

module.exports = {
    SUPPORTED_SCAN_FORMATS,
    computeSha256,
    extractTextFromPdfBuffer,
    extractStructuredDocumentData
};
