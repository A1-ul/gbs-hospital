"use strict";

/*
====================================================
GBS HOSPITAL MANAGEMENT SYSTEM
MIGRATION SERVICE MODULE - PARSERS & VALIDATION ENGINE
Phase 20 Production Hardened - CommonJS Only
LOCATION: src/modules/migration/helpers/migration-parsers.js
====================================================
*/

const zlib = require("zlib");

/**
 * Supported Data Sources per Master Blueprint
 */
const SUPPORTED_SOURCES = [
    { code: "EXCEL", name: "Microsoft Excel (.xlsx, .xls)", icon: "file-spreadsheet" },
    { code: "CSV", name: "Comma Separated Values (.csv)", icon: "file-text" },
    { code: "JSON", name: "JavaScript Object Notation (.json)", icon: "code" },
    { code: "GOOGLE_SHEETS", name: "Google Sheets Cloud Sync", icon: "table" },
    { code: "POSTGRESQL", name: "PostgreSQL Database Dump / SQL", icon: "database" },
    { code: "MYSQL", name: "MySQL Database Dump / SQL", icon: "database" },
    { code: "SQL_SERVER", name: "Microsoft SQL Server", icon: "server" },
    { code: "FIREBASE", name: "Google Firebase / Firestore Export", icon: "flame" },
    { code: "REST_API", name: "Legacy Hospital REST API Connector", icon: "globe" },
    { code: "GBS_LEGACY", name: "Legacy GBS Hospital System V1", icon: "archive" }
];

/**
 * Supported Target Entities and their destination schema specifications
 */
const TARGET_ENTITIES = {
    PATIENTS: {
        label: "Patients (Master Patient Index)",
        table: "Patient",
        requiredFields: ["firstName", "lastName", "gender", "dateOfBirth"],
        fields: [
            { key: "firstName", label: "First Name", type: "string", required: true },
            { key: "lastName", label: "Last Name", type: "string", required: true },
            { key: "gender", label: "Gender (MALE/FEMALE/OTHER)", type: "string", required: true },
            { key: "dateOfBirth", label: "Date of Birth (YYYY-MM-DD)", type: "date", required: true },
            { key: "phone", label: "Phone Number", type: "string", required: false },
            { key: "nationalId", label: "National ID / Ghana Card", type: "string", required: false },
            { key: "nhisNumber", label: "NHIS Number", type: "string", required: false },
            { key: "address", label: "Residential Address", type: "string", required: false },
            { key: "bloodGroup", label: "Blood Group", type: "string", required: false }
        ]
    },
    INVENTORY_ITEMS: {
        label: "Pharmacy & Medical Supplies Inventory",
        table: "PharmacyItem",
        requiredFields: ["name", "category", "unitPrice"],
        fields: [
            { key: "name", label: "Item Name / Generic Name", type: "string", required: true },
            { key: "category", label: "Category", type: "string", required: true },
            { key: "unitPrice", label: "Unit Dispensing Price (GHS)", type: "number", required: true },
            { key: "dosageForm", label: "Dosage Form (TABLET/SYRUP/INJECTION)", type: "string", required: false },
            { key: "strength", label: "Strength (e.g. 500mg)", type: "string", required: false },
            { key: "reorderLevel", label: "Reorder Minimum Threshold", type: "number", required: false },
            { key: "currentStock", label: "Initial Quantity on Hand", type: "number", required: false }
        ]
    },
    BILLING_TARIFFS: {
        label: "Billing & Diagnostic Tariffs (G-DRG / Cash)",
        table: "BillingTariffItem",
        requiredFields: ["code", "name", "standardCashPrice"],
        fields: [
            { key: "code", label: "Tariff Service Code", type: "string", required: true },
            { key: "name", label: "Tariff Description", type: "string", required: true },
            { key: "category", label: "Category (CONSULTATION/LAB/RAD/SURG)", type: "string", required: false },
            { key: "standardCashPrice", label: "Standard Cash Tariff (GHS)", type: "number", required: true },
            { key: "nhisPrice", label: "NHIS Tariff (GHS)", type: "number", required: false },
            { key: "nhisCovered", label: "NHIS Covered (true/false)", type: "boolean", required: false }
        ]
    },
    STAFF_RECORDS: {
        label: "Clinical & Hospital Staff Cadres",
        table: "HospitalStaff",
        requiredFields: ["firstName", "lastName", "role"],
        fields: [
            { key: "firstName", label: "First Name", type: "string", required: true },
            { key: "lastName", label: "Last Name", type: "string", required: true },
            { key: "role", label: "Operational Role", type: "string", required: true },
            { key: "email", label: "Official Email", type: "string", required: false },
            { key: "licenseNumber", label: "Council License PIN", type: "string", required: false },
            { key: "department", label: "Department", type: "string", required: false }
        ]
    }
};

/**
 * Robust CSV parser handling quotes, commas, escapes, and line breaks
 * @param {string} csvText 
 * @returns {Array<Object>} parsed rows with headers as keys
 */
function parseCsv(csvText) {
    if (!csvText || typeof csvText !== "string") return [];

    const lines = [];
    let currentLine = [];
    let currentField = "";
    let insideQuote = false;

    for (let i = 0; i < csvText.length; i++) {
        const char = csvText[i];
        const nextChar = csvText[i + 1];

        if (char === '"') {
            if (insideQuote && nextChar === '"') {
                currentField += '"';
                i++; // Skip escaped quote
            } else {
                insideQuote = !insideQuote;
            }
        } else if (char === ',' && !insideQuote) {
            currentLine.push(currentField.trim());
            currentField = "";
        } else if ((char === '\r' || char === '\n') && !insideQuote) {
            if (char === '\r' && nextChar === '\n') i++; // Skip CRLF
            currentLine.push(currentField.trim());
            if (currentLine.some(f => f.length > 0)) {
                lines.push(currentLine);
            }
            currentLine = [];
            currentField = "";
        } else {
            currentField += char;
        }
    }

    if (currentField.length > 0 || currentLine.length > 0) {
        currentLine.push(currentField.trim());
        if (currentLine.some(f => f.length > 0)) {
            lines.push(currentLine);
        }
    }

    if (lines.length < 2) return [];

    // Detect TSV (tab-delimited) vs CSV
    if (lines[0].length === 1 && lines[0][0].includes("\t")) {
        const tsvLines = csvText
            .split(/\r?\n/)
            .map((l) => l.trimEnd())
            .filter((l) => l.trim().length > 0)
            .map((l) => l.split("\t").map((cell) => cell.replace(/^["']|["']$/g, "").trim()));
        if (tsvLines.length < 2) return [];
        const tsvHeaders = tsvLines[0];
        return tsvLines.slice(1).map((row) => {
            const rec = {};
            tsvHeaders.forEach((h, idx) => {
                rec[h] = row[idx] !== undefined ? row[idx] : "";
            });
            return rec;
        });
    }

    const headers = lines[0].map(h => h.replace(/^["']|["']$/g, '').trim());
    const records = [];

    for (let r = 1; r < lines.length; r++) {
        const row = lines[r];
        const record = {};
        for (let c = 0; c < headers.length; c++) {
            const h = headers[c];
            record[h] = row[c] !== undefined ? row[c].replace(/^["']|["']$/g, '') : "";
        }
        records.push(record);
    }

    return records;
}

/**
 * Unescape XML/HTML entities
 */
function decodeXmlEntities(str) {
    return String(str || "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
        .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Extract ZIP entries from an OOXML (.xlsx) Buffer using built-in Node zlib (zero external deps)
 */
function extractZipEntries(buf) {
    const entries = {};
    if (!Buffer.isBuffer(buf) || buf.length < 22) return entries;

    // Locate End of Central Directory (EOCD) signature 0x06054b50
    let eocdOffset = -1;
    const minOffset = Math.max(0, buf.length - 65557);
    for (let i = buf.length - 22; i >= minOffset; i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) {
            eocdOffset = i;
            break;
        }
    }

    if (eocdOffset !== -1) {
        const cdEntries = buf.readUInt16LE(eocdOffset + 10);
        let offset = buf.readUInt32LE(eocdOffset + 16);

        for (let idx = 0; idx < cdEntries && offset + 46 <= buf.length; idx++) {
            if (buf.readUInt32LE(offset) !== 0x02014b50) break;
            const compressionMethod = buf.readUInt16LE(offset + 10);
            const compressedSize = buf.readUInt32LE(offset + 20);
            const nameLen = buf.readUInt16LE(offset + 28);
            const extraLen = buf.readUInt16LE(offset + 30);
            const commentLen = buf.readUInt16LE(offset + 32);
            const localHeaderOffset = buf.readUInt32LE(offset + 42);
            const entryName = buf.slice(offset + 46, offset + 46 + nameLen).toString("utf8");

            if (localHeaderOffset + 30 <= buf.length && buf.readUInt32LE(localHeaderOffset) === 0x04034b50) {
                const lNameLen = buf.readUInt16LE(localHeaderOffset + 26);
                const lExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
                const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
                const rawSlice = buf.slice(dataStart, dataStart + compressedSize);
                try {
                    if (compressionMethod === 0) {
                        entries[entryName] = rawSlice;
                    } else if (compressionMethod === 8) {
                        entries[entryName] = zlib.inflateRawSync(rawSlice);
                    }
                } catch (_inflateErr) {
                    // skip corrupt entry safely
                }
            }

            offset += 46 + nameLen + extraLen + commentLen;
        }
    }

    return entries;
}

/**
 * Convert Excel column letters (A, B, ..., Z, AA, AB...) to 0-based column index
 */
function excelColToIndex(colLetters) {
    let idx = 0;
    const upper = String(colLetters || "").toUpperCase();
    for (let i = 0; i < upper.length; i++) {
        idx = idx * 26 + (upper.charCodeAt(i) - 64);
    }
    return idx - 1;
}

/**
 * Real Microsoft Excel Parser supporting:
 * 1. Native OOXML .xlsx (Buffer, Base64 string, or data:...;base64,... URI)
 * 2. Excel SpreadsheetML .xml / .xls (<Row><Cell><Data>...)
 * 3. HTML Table .xls exports (<table><tr><th>/<td>...)
 * 4. Tab/CSV spreadsheet copy-paste fallback
 */
function parseExcel(input) {
    if (!input) return [];

    let buf = null;
    let text = null;

    if (Buffer.isBuffer(input)) {
        buf = input;
    } else if (typeof input === "string") {
        const trimmed = input.trim();
        if (trimmed.startsWith("data:") && trimmed.includes(";base64,")) {
            buf = Buffer.from(trimmed.split(";base64,")[1], "base64");
        } else if (/^[A-Za-z0-9+/=\r\n]+$/.test(trimmed) && trimmed.length >= 32 && trimmed.startsWith("UEsDB")) {
            // PKZIP ("PK\x03\x04") Base64 header
            buf = Buffer.from(trimmed, "base64");
        } else {
            text = trimmed;
        }
    } else if (Array.isArray(input)) {
        return input;
    }

    // 1. Native OOXML .xlsx ZIP parsing
    if (buf && buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b) {
        const entries = extractZipEntries(buf);
        const sharedStrings = [];

        if (entries["xl/sharedStrings.xml"]) {
            const ssXml = entries["xl/sharedStrings.xml"].toString("utf8");
            const siMatches = ssXml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || [];
            for (const si of siMatches) {
                const tMatches = si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) || [];
                const combined = tMatches
                    .map((t) => decodeXmlEntities(t.replace(/<\/?t\b[^>]*>/g, "")))
                    .join("");
                sharedStrings.push(combined);
            }
        }

        const sheetKey =
            entries["xl/worksheets/sheet1.xml"]
                ? "xl/worksheets/sheet1.xml"
                : Object.keys(entries).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));

        if (!sheetKey || !entries[sheetKey]) return [];

        const sheetXml = entries[sheetKey].toString("utf8");
        const rowMatches = sheetXml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || [];
        const matrix = [];

        for (const rowXml of rowMatches) {
            const rowCells = [];
            const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
            let m;
            let seqCol = 0;

            while ((m = cellRegex.exec(rowXml)) !== null) {
                const attrs = m[1] || "";
                const inner = m[2] || "";
                const refMatch = attrs.match(/\br="([A-Z]+)\d+"/i);
                const colIdx = refMatch ? excelColToIndex(refMatch[1]) : seqCol;
                seqCol = colIdx + 1;

                const typeMatch = attrs.match(/\bt="([^"]+)"/i);
                const cellType = typeMatch ? typeMatch[1] : "";

                let val = "";
                if (cellType === "inlineStr") {
                    const tMatch = inner.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
                    val = tMatch ? decodeXmlEntities(tMatch[1]) : "";
                } else {
                    const vMatch = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
                    const rawVal = vMatch ? decodeXmlEntities(vMatch[1]) : "";
                    if (cellType === "s") {
                        const sIdx = parseInt(rawVal, 10);
                        val = Number.isInteger(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : "";
                    } else if (cellType === "b") {
                        val = rawVal === "1" ? "true" : "false";
                    } else {
                        val = rawVal;
                    }
                }
                rowCells[colIdx] = String(val).trim();
            }

            if (rowCells.some((c) => c !== undefined && String(c).trim() !== "")) {
                matrix.push(rowCells);
            }
        }

        if (matrix.length < 2) return [];
        const headers = matrix[0].map((h, i) => (h && String(h).trim()) || `column_${i + 1}`);
        return matrix.slice(1).map((row) => {
            const rec = {};
            headers.forEach((h, i) => {
                rec[h] = row[i] !== undefined ? row[i] : "";
            });
            return rec;
        });
    }

    // Decode Buffer to text if not ZIP
    if (buf && !text) {
        text = buf.toString("utf8");
    }
    if (!text) return [];

    // 2. Excel SpreadsheetML XML (.xml / .xls)
    if (/<Row\b/i.test(text) && /<Cell\b/i.test(text)) {
        const rows = text.match(/<Row\b[^>]*>[\s\S]*?<\/Row>/gi) || [];
        const matrix = rows.map((r) => {
            const cells = r.match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/gi) || [];
            return cells.map((c) => decodeXmlEntities(c.replace(/<\/?Data\b[^>]*>/gi, "")).trim());
        }).filter((r) => r.length > 0);
        if (matrix.length >= 2) {
            const headers = matrix[0];
            return matrix.slice(1).map((row) => {
                const rec = {};
                headers.forEach((h, i) => {
                    rec[h] = row[i] !== undefined ? row[i] : "";
                });
                return rec;
            });
        }
    }

    // 3. HTML Table .xls export
    if (/<tr\b/i.test(text) && /<t[dh]\b/i.test(text)) {
        const rows = text.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
        const matrix = rows.map((r) => {
            const cells = r.match(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi) || [];
            return cells.map((c) => decodeXmlEntities(c.replace(/<[^>]+>/g, "")).trim());
        }).filter((r) => r.length > 0);
        if (matrix.length >= 2) {
            const headers = matrix[0];
            return matrix.slice(1).map((row) => {
                const rec = {};
                headers.forEach((h, i) => {
                    rec[h] = row[i] !== undefined ? row[i] : "";
                });
                return rec;
            });
        }
    }

    // 4. Spreadsheet CSV / TSV copy-paste fallback
    return parseCsv(text);
}

/**
 * Split a SQL VALUES tuple list safely respecting single-quoted strings and nested parens
 */
function parseSqlValueTuples(valuesClause) {
    const tuples = [];
    let inQuote = false;
    let depth = 0;
    let currentTuple = [];
    let currentToken = "";

    for (let i = 0; i < valuesClause.length; i++) {
        const ch = valuesClause[i];
        const next = valuesClause[i + 1];

        if (inQuote) {
            if (ch === "\\" && next !== undefined) {
                currentToken += next;
                i++;
            } else if (ch === "'" && next === "'") {
                currentToken += "'";
                i++;
            } else if (ch === "'") {
                inQuote = false;
            } else {
                currentToken += ch;
            }
            continue;
        }

        if (ch === "'") {
            inQuote = true;
            continue;
        }

        if (ch === "(") {
            if (depth === 0) {
                currentTuple = [];
                currentToken = "";
            } else {
                currentToken += ch;
            }
            depth++;
        } else if (ch === ")") {
            depth--;
            if (depth === 0) {
                currentTuple.push(normalizeSqlScalar(currentToken));
                tuples.push(currentTuple);
                currentTuple = [];
                currentToken = "";
            } else {
                currentToken += ch;
            }
        } else if (ch === "," && depth === 1) {
            currentTuple.push(normalizeSqlScalar(currentToken));
            currentToken = "";
        } else if (depth >= 1) {
            currentToken += ch;
        }
    }

    return tuples;
}

function normalizeSqlScalar(raw) {
    const t = String(raw || "").trim();
    if (/^NULL$/i.test(t)) return "";
    if (/^TRUE$/i.test(t)) return true;
    if (/^FALSE$/i.test(t)) return false;
    return t;
}

/**
 * Real SQL Dump Parser supporting PostgreSQL, MySQL, and SQL Server INSERT statements
 */
function parseSqlDump(sqlText) {
    if (!sqlText || typeof sqlText !== "string") return [];

    // Strip block comments and single-line -- comments (outside quotes)
    const cleaned = sqlText
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(/^\s*--.*$/gm, " ");

    const records = [];
    const insertRegex = /INSERT\s+INTO\s+(?:["`[\]]?[a-zA-Z0-9_.]+["`[\]]?)\s*\(([^)]+)\)\s*VALUES\s*([\s\S]*?)(?:;|$)/gi;
    let match;

    while ((match = insertRegex.exec(cleaned)) !== null) {
        const rawCols = match[1]
            .split(",")
            .map((c) => c.trim().replace(/^["`[\]]+|["`[\]]+$/g, ""));
        const valuesBlock = match[2];
        const tuples = parseSqlValueTuples(valuesBlock);

        for (const tuple of tuples) {
            const rec = {};
            rawCols.forEach((col, idx) => {
                rec[col] = tuple[idx] !== undefined ? tuple[idx] : "";
            });
            records.push(rec);
        }
    }

    return records;
}

/**
 * Flatten a Firestore REST document { fields: { key: { stringValue|integerValue|... } } }
 */
function flattenFirestoreDoc(doc) {
    if (!doc || typeof doc !== "object" || !doc.fields || typeof doc.fields !== "object") {
        return doc;
    }
    const out = {};
    for (const [key, typedVal] of Object.entries(doc.fields)) {
        if (!typedVal || typeof typedVal !== "object") {
            out[key] = typedVal;
        } else if (typedVal.stringValue !== undefined) out[key] = typedVal.stringValue;
        else if (typedVal.integerValue !== undefined) out[key] = Number(typedVal.integerValue);
        else if (typedVal.doubleValue !== undefined) out[key] = Number(typedVal.doubleValue);
        else if (typedVal.booleanValue !== undefined) out[key] = Boolean(typedVal.booleanValue);
        else if (typedVal.timestampValue !== undefined) out[key] = typedVal.timestampValue;
        else if (typedVal.nullValue !== undefined) out[key] = "";
        else out[key] = typedVal;
    }
    return out;
}

/**
 * Parses raw JSON, REST API envelopes, Firebase Firestore exports, or NDJSON streams
 */
function parseJson(input) {
    if (Array.isArray(input)) return input.map(flattenFirestoreDoc);
    if (input && typeof input === "object") {
        const nested =
            input.data?.items ||
            input.data?.records ||
            input.data?.results ||
            input.data ||
            input.records ||
            input.items ||
            input.results ||
            input.rows ||
            input.documents;
        if (Array.isArray(nested)) return nested.map(flattenFirestoreDoc);
        return [flattenFirestoreDoc(input)];
    }
    if (typeof input !== "string") return [];

    const trimmed = input.trim();
    if (!trimmed) return [];

    try {
        const parsed = JSON.parse(trimmed);
        return parseJson(parsed);
    } catch (_e) {
        // Fallback: NDJSON (newline-delimited JSON objects)
        const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const ndjson = [];
        for (const line of lines) {
            try {
                const obj = JSON.parse(line);
                if (obj && typeof obj === "object" && !Array.isArray(obj)) {
                    ndjson.push(flattenFirestoreDoc(obj));
                }
            } catch (_lineErr) {
                return [];
            }
        }
        return ndjson;
    }
}

/**
 * Alias for REST API / Firebase / Legacy GBS JSON envelope parsing
 */
function parseApiPayload(input) {
    return parseJson(input);
}

/**
 * Unified Multi-Format Migration Input Dispatcher
 */
function parseMigrationInput(sourceType, rawData, fileName = "") {
    const normalizedSource = String(sourceType || "").trim().toUpperCase();
    const ext = String(fileName || "").trim().toLowerCase();

    if (
        normalizedSource === "EXCEL" ||
        ext.endsWith(".xlsx") ||
        ext.endsWith(".xls") ||
        (typeof rawData === "string" && (rawData.startsWith("data:application/vnd") || rawData.trim().startsWith("UEsDB")))
    ) {
        return { records: parseExcel(rawData), detectedFormat: "EXCEL" };
    }

    if (
        ["POSTGRESQL", "MYSQL", "SQL_SERVER", "SQL"].includes(normalizedSource) ||
        ext.endsWith(".sql") ||
        (typeof rawData === "string" && /^\s*(?:--[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*INSERT\s+INTO\s+/i.test(rawData))
    ) {
        const sqlRecords = parseSqlDump(rawData);
        if (sqlRecords.length > 0) {
            return { records: sqlRecords, detectedFormat: "SQL_DUMP" };
        }
    }

    if (["REST_API", "FIREBASE", "GBS_LEGACY", "JSON"].includes(normalizedSource) || ext.endsWith(".json")) {
        const jsonRecords = parseApiPayload(rawData);
        if (jsonRecords.length > 0) {
            return { records: jsonRecords, detectedFormat: normalizedSource || "JSON" };
        }
    }

    if (["CSV", "GOOGLE_SHEETS", "TSV"].includes(normalizedSource) || ext.endsWith(".csv") || ext.endsWith(".tsv")) {
        const csvRecords = parseCsv(rawData);
        if (csvRecords.length > 0) {
            return { records: csvRecords, detectedFormat: "CSV" };
        }
    }

    // Intelligent content fallback
    if (typeof rawData === "string") {
        if (/INSERT\s+INTO\s+/i.test(rawData)) {
            const sqlFallback = parseSqlDump(rawData);
            if (sqlFallback.length > 0) return { records: sqlFallback, detectedFormat: "SQL_DUMP" };
        }
        const jsonFallback = parseApiPayload(rawData);
        if (jsonFallback.length > 0) return { records: jsonFallback, detectedFormat: "JSON" };
        const csvFallback = parseCsv(rawData);
        if (csvFallback.length > 0) return { records: csvFallback, detectedFormat: "CSV" };
    } else {
        const objFallback = parseApiPayload(rawData);
        if (objFallback.length > 0) return { records: objFallback, detectedFormat: "JSON" };
    }

    return { records: [], detectedFormat: normalizedSource || "UNKNOWN" };
}

/**
 * Validates a mapped entity record against target entity requirements
 * @param {Object} mappedData 
 * @param {string} targetEntity 
 * @returns {Array} errors list
 */
function validateEntityRecord(mappedData, targetEntity) {
    const spec = TARGET_ENTITIES[targetEntity];
    if (!spec) return [`Unsupported target entity: ${targetEntity}`];

    const errors = [];

    // Required fields check
    for (const reqField of spec.requiredFields) {
        const val = mappedData[reqField];
        if (val === undefined || val === null || String(val).trim() === "") {
            errors.push(`Missing mandatory field: '${reqField}'`);
        }
    }

    // Type specific checks
    if (targetEntity === "PATIENTS") {
        if (mappedData.dateOfBirth) {
            const d = new Date(mappedData.dateOfBirth);
            if (isNaN(d.getTime())) {
                errors.push("Invalid date format for 'dateOfBirth'. Expected YYYY-MM-DD.");
            }
        }
        if (mappedData.gender) {
            const g = String(mappedData.gender).toUpperCase();
            if (!["MALE", "FEMALE", "OTHER", "M", "F"].includes(g)) {
                errors.push("Invalid gender value. Must be MALE, FEMALE, or OTHER.");
            }
        }
    } else if (targetEntity === "INVENTORY_ITEMS") {
        if (mappedData.unitPrice !== undefined && mappedData.unitPrice !== null) {
            const p = parseFloat(mappedData.unitPrice);
            if (isNaN(p) || p < 0) {
                errors.push("unitPrice must be a positive number.");
            }
        }
    } else if (targetEntity === "BILLING_TARIFFS") {
        if (mappedData.standardCashPrice !== undefined && mappedData.standardCashPrice !== null) {
            const p = parseFloat(mappedData.standardCashPrice);
            if (isNaN(p) || p < 0) {
                errors.push("standardCashPrice must be a positive number.");
            }
        }
    }

    return errors;
}

module.exports = {
    SUPPORTED_SOURCES,
    TARGET_ENTITIES,
    parseCsv,
    parseExcel,
    parseSqlDump,
    parseJson,
    parseApiPayload,
    parseMigrationInput,
    validateEntityRecord
};
