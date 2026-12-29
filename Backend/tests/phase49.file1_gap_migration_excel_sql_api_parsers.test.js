"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
PHASE 49 (FILE 1 — PHASE 3): REAL MIGRATION PARSERS (EXCEL .XLSX, SQL DUMP, REST API/FIRESTORE)
CommonJS Only — Real PostgreSQL 16 Verification
LOCATION: Backend/tests/phase49.file1_gap_migration_excel_sql_api_parsers.test.js
================================================================================
*/

const zlib = require("zlib");
const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");

const DEV_EMAIL = (process.env.DEVELOPER_ROOT_EMAIL || "gabosei48@gmail.com").trim().toLowerCase();
const DEV_PASS = process.env.DEVELOPER_ROOT_PASSWORD || "DevBootstrap123!";

/**
 * Build a real standards-compliant OOXML .xlsx ZIP archive in memory (deflated)
 */
function buildRealXlsxBase64(headers, rows) {
    const sharedStrings = [];
    const ssIndex = (str) => {
        const val = String(str);
        const existing = sharedStrings.indexOf(val);
        if (existing !== -1) return existing;
        sharedStrings.push(val);
        return sharedStrings.length - 1;
    };

    const allRows = [headers, ...rows];
    const rowXmlParts = allRows.map((row, rIdx) => {
        const rNum = rIdx + 1;
        const cells = row
            .map((cell, cIdx) => {
                const colLetter = String.fromCharCode(65 + cIdx);
                const ref = `${colLetter}${rNum}`;
                if (typeof cell === "number") {
                    return `<c r="${ref}"><v>${cell}</v></c>`;
                }
                return `<c r="${ref}" t="s"><v>${ssIndex(cell)}</v></c>`;
            })
            .join("");
        return `<row r="${rNum}">${cells}</row>`;
    });

    const sheetXml =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXmlParts.join("")}</sheetData></worksheet>`;

    const ssXml =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">` +
        sharedStrings.map((s) => `<si><t>${s}</t></si>`).join("") +
        `</sst>`;

    const files = [
        { name: "xl/sharedStrings.xml", content: Buffer.from(ssXml, "utf8") },
        { name: "xl/worksheets/sheet1.xml", content: Buffer.from(sheetXml, "utf8") }
    ];

    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    for (const f of files) {
        const nameBuf = Buffer.from(f.name, "utf8");
        const compressed = zlib.deflateRawSync(f.content);

        const localHeader = Buffer.alloc(30);
        localHeader.writeUInt32LE(0x04034b50, 0);
        localHeader.writeUInt16LE(20, 4);
        localHeader.writeUInt16LE(0, 6);
        localHeader.writeUInt16LE(8, 8); // Deflate
        localHeader.writeUInt16LE(0, 10);
        localHeader.writeUInt16LE(0, 12);
        localHeader.writeUInt32LE(0, 14);
        localHeader.writeUInt32LE(compressed.length, 18);
        localHeader.writeUInt32LE(f.content.length, 22);
        localHeader.writeUInt16LE(nameBuf.length, 26);
        localHeader.writeUInt16LE(0, 28);

        localChunks.push(localHeader, nameBuf, compressed);

        const centralHeader = Buffer.alloc(46);
        centralHeader.writeUInt32LE(0x02014b50, 0);
        centralHeader.writeUInt16LE(20, 4);
        centralHeader.writeUInt16LE(20, 6);
        centralHeader.writeUInt16LE(0, 8);
        centralHeader.writeUInt16LE(8, 10);
        centralHeader.writeUInt16LE(0, 12);
        centralHeader.writeUInt16LE(0, 14);
        centralHeader.writeUInt32LE(0, 16);
        centralHeader.writeUInt32LE(compressed.length, 20);
        centralHeader.writeUInt32LE(f.content.length, 24);
        centralHeader.writeUInt16LE(nameBuf.length, 28);
        centralHeader.writeUInt16LE(0, 30);
        centralHeader.writeUInt16LE(0, 32);
        centralHeader.writeUInt16LE(0, 34);
        centralHeader.writeUInt16LE(0, 36);
        centralHeader.writeUInt32LE(0, 38);
        centralHeader.writeUInt32LE(offset, 42);

        centralChunks.push(centralHeader, nameBuf);
        offset += localHeader.length + nameBuf.length + compressed.length;
    }

    const centralDir = Buffer.concat(centralChunks);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(centralDir.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    const zipBuf = Buffer.concat([...localChunks, centralDir, eocd]);
    return `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${zipBuf.toString("base64")}`;
}

describe("Phase 49: Real Migration Parsers — Native Excel (.xlsx), SQL Dump & REST API/Firestore", () => {
    let devToken;
    const createdJobIds = [];
    const tag = Date.now().toString(36);

    beforeAll(async () => {
        const devLogin = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: DEV_EMAIL, password: DEV_PASS });
        expect(devLogin.statusCode).toBe(200);
        devToken = devLogin.body.data.token;
    });

    afterAll(async () => {
        for (const jobId of createdJobIds) {
            await prisma.migrationRecordItem.deleteMany({ where: { jobId } }).catch(() => {});
            await prisma.migrationJob.delete({ where: { id: jobId } }).catch(() => {});
        }
    });

    test("1. Native binary Microsoft Excel (.xlsx) workbook parses cleanly, imports into PostgreSQL, and rolls back atomically", async () => {
        const xlsxDataUrl = buildRealXlsxBase64(
            ["firstName", "lastName", "gender", "dateOfBirth", "phone"],
            [
                ["ExcelOne", `Patient_${tag}`, "FEMALE", "1991-03-14", "+233240049001"],
                ["ExcelTwo", `Patient_${tag}`, "MALE", "1985-08-22", "+233240049002"]
            ]
        );

        const initRes = await request(app)
            .post("/api/v1/migration/jobs")
            .set("Authorization", `Bearer ${devToken}`)
            .send({
                targetEntity: "PATIENTS",
                sourceType: "EXCEL",
                fileName: `patients_${tag}.xlsx`,
                rawData: xlsxDataUrl
            });

        expect(initRes.statusCode).toBe(201);
        expect(initRes.body.data.totalRecords).toBe(2);
        expect(initRes.body.data.detectedHeaders).toEqual(["firstName", "lastName", "gender", "dateOfBirth", "phone"]);

        const jobId = initRes.body.data.job.id;
        createdJobIds.push(jobId);

        const mapRes = await request(app)
            .post(`/api/v1/migration/jobs/${jobId}/mapping`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({
                columnMappings: {
                    firstName: "firstName",
                    lastName: "lastName",
                    gender: "gender",
                    dateOfBirth: "dateOfBirth",
                    phone: "phone"
                }
            });
        expect(mapRes.statusCode).toBe(200);
        expect(mapRes.body.data.summary.valid).toBe(2);

        const approveRes = await request(app)
            .post(`/api/v1/migration/jobs/${jobId}/approve`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({});
        expect(approveRes.statusCode).toBe(200);

        const execRes = await request(app)
            .post(`/api/v1/migration/jobs/${jobId}/execute`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({ duplicateStrategy: "SKIP" });
        expect(execRes.statusCode).toBe(200);
        expect(execRes.body.data.summary.imported).toBe(2);

        // Atomic rollback cleans up imported Patient rows cleanly
        const rbRes = await request(app)
            .post(`/api/v1/migration/jobs/${jobId}/rollback`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({ reason: "Phase 49 automated verification rollback" });
        expect(rbRes.statusCode).toBe(200);
        expect(rbRes.body.data.revertedCount).toBe(2);
    });

    test("2. Real PostgreSQL/MySQL SQL Dump (INSERT INTO ... VALUES ...) parses multi-row statements cleanly", async () => {
        const sqlDump = `
-- Legacy Hospital SQL Backup
INSERT INTO "billing_tariffs" ("code", "name", "category", "standardCashPrice", "nhisCovered") VALUES
('SQL-P49-1-${tag}', 'Specialist ECG Scan', 'CONSULTATION', 120.50, TRUE),
('SQL-P49-2-${tag}', 'Complete Blood Count', 'LAB', 85.00, FALSE);
`;

        const initRes = await request(app)
            .post("/api/v1/migration/jobs")
            .set("Authorization", `Bearer ${devToken}`)
            .send({
                targetEntity: "BILLING_TARIFFS",
                sourceType: "POSTGRESQL",
                fileName: `tariffs_${tag}.sql`,
                rawData: sqlDump
            });

        expect(initRes.statusCode).toBe(201);
        expect(initRes.body.data.totalRecords).toBe(2);
        expect(initRes.body.data.detectedHeaders).toContain("standardCashPrice");
        expect(initRes.body.data.job.previewData[0].code).toBe(`SQL-P49-1-${tag}`);
        createdJobIds.push(initRes.body.data.job.id);
    });

    test("3. REST API nested JSON envelope and Firebase Firestore document export parse cleanly", async () => {
        const restEnvelope = JSON.stringify({
            status: "ok",
            data: {
                items: [
                    { name: `Cefuroxime 500mg ${tag}`, category: "ANTIBIOTIC", unitPrice: 45 },
                    { name: `Paracetamol 500mg ${tag}`, category: "ANALGESIC", unitPrice: 12 }
                ]
            }
        });

        const restRes = await request(app)
            .post("/api/v1/migration/jobs")
            .set("Authorization", `Bearer ${devToken}`)
            .send({
                targetEntity: "INVENTORY_ITEMS",
                sourceType: "REST_API",
                fileName: `pharmacy_api_${tag}.json`,
                rawData: restEnvelope
            });

        expect(restRes.statusCode).toBe(201);
        expect(restRes.body.data.totalRecords).toBe(2);
        createdJobIds.push(restRes.body.data.job.id);

        const firestoreExport = JSON.stringify({
            documents: [
                {
                    fields: {
                        firstName: { stringValue: "Firestore" },
                        lastName: { stringValue: `Patient_${tag}` },
                        gender: { stringValue: "MALE" },
                        dateOfBirth: { stringValue: "1990-01-10" }
                    }
                }
            ]
        });

        const fbRes = await request(app)
            .post("/api/v1/migration/jobs")
            .set("Authorization", `Bearer ${devToken}`)
            .send({
                targetEntity: "PATIENTS",
                sourceType: "FIREBASE",
                fileName: `firestore_${tag}.json`,
                rawData: firestoreExport
            });

        expect(fbRes.statusCode).toBe(201);
        expect(fbRes.body.data.totalRecords).toBe(1);
        expect(fbRes.body.data.job.previewData[0].firstName).toBe("Firestore");
        createdJobIds.push(fbRes.body.data.job.id);
    });
});
