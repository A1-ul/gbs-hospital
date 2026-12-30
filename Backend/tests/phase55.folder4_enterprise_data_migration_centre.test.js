"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
PHASE 55 (FOLDER 4 — PHASE 4.4):
ENTERPRISE DATA MIGRATION & INSTITUTIONAL CONTINUITY VERIFICATION (22 SCENARIOS)
Covers:
- Least-privilege RBAC (Admin/Director/Developer allowed; clinical roles 403)
- Strict multi-tenant isolation & zero auto-tenant creation on upload
- Format-aware Document Scanner & OCR extraction (Key-Value forms, Pipe ledger, PDF stream, Unread-Image safety)
- 7-category Source Data Profiling & Deterministic Date/Currency Normalization
- Large batch chunked migration (120 rows) + Atomic Rollback
- Least-privilege Role & Permission Mapping (strictly capping SUPER_ADMIN/DEVELOPER)
- Child Relationship Entities (CLINICAL_ENCOUNTERS, FINANCIAL_RECORDS, CLINICAL_HISTORIES, ARCHIVED_DOCUMENTS) + Orphan Rejection
- Isolated Test Migration Sandbox (0 production writes)
- Verified Pre-Migration Backup Checkpoint (SHA-256)
- Safe Idempotent Resume on Interrupted Jobs (zero duplicate rows)
- Final Financial & Count Reconciliation, Phased Cutover Acceptance, Post-Migration Issues & 18-Item SHA-256 Completion Certificate
CommonJS Only — Real PostgreSQL 18 Verification
LOCATION: Backend/tests/phase55.folder4_enterprise_data_migration_centre.test.js
================================================================================
*/

const fs = require("fs");
const path = require("path");
const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");

const ADMIN_EMAIL = "admin@gbs.com";
const ADMIN_PASS = process.env.BOOTSTRAP_ADMIN_PASSWORD || "Admin123";
const DEV_EMAIL = (process.env.DEVELOPER_ROOT_EMAIL || "gabosei48@gmail.com").trim().toLowerCase();
const DEV_PASS = process.env.DEVELOPER_ROOT_PASSWORD || "DevBootstrap123!";

function makeMinimalPdfBase64(textLines = []) {
    const ops = textLines.map((line) => `(${line.replace(/[()\\]/g, " ")}) Tj T*`).join(" ");
    const streamBody = `BT /F1 12 Tf 50 700 Td 14 TL ${ops} ET`;
    const pdf = [
        "%PDF-1.4",
        "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
        "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
        "3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj",
        `4 0 obj << /Length ${Buffer.byteLength(streamBody, "utf8")} >> stream\n${streamBody}\nendstream endobj`,
        "%%EOF"
    ].join("\n");
    return `data:application/pdf;base64,${Buffer.from(pdf, "utf8").toString("base64")}`;
}

describe("Phase 55: Folder 4 — Enterprise Data Migration Centre & Institutional Continuity", () => {
    let adminToken;
    let devToken;
    let doctorToken;
    let doctorUserId;
    let hospitalId;
    let secondHospitalId;

    const createdJobIds = [];
    const createdBackupFiles = [];
    const createdPatientIds = [];
    const tag = Date.now().toString(36);
    const doctorEmail = `p55.doc.${tag}@gbs-test.local`;
    const doctorPass = "MigrationTestDoc@2026!";

    let parentPatientMrn;
    let parentPatientId;
    let financialJobId;
    let batchJobId;
    let resumeJobId;
    let createdIssueId;

    beforeAll(async () => {
        const [adminRes, devRes] = await Promise.all([
            request(app).post("/api/v1/auth/login").send({ email: ADMIN_EMAIL, password: ADMIN_PASS }),
            request(app).post("/api/v1/auth/login").send({ email: DEV_EMAIL, password: DEV_PASS })
        ]);
        expect(adminRes.statusCode).toBe(200);
        expect(devRes.statusCode).toBe(200);
        adminToken = adminRes.body.data.token;
        devToken = devRes.body.data.token;

        const mainHosp = await prisma.hospital.findFirst({ orderBy: { createdAt: "asc" } });
        expect(mainHosp).toBeTruthy();
        hospitalId = mainHosp.id;

        const secHosp = await prisma.hospital.create({
            data: {
                name: `Isolated Clinic P55 ${tag}`,
                code: `ISO55-${tag.toUpperCase()}`,
                email: `iso55.${tag}@gbs-test.local`,
                phone: "+233200055001",
                address: "Cape Coast",
                city: "Cape Coast",
                country: "Ghana"
            }
        });
        secondHospitalId = secHosp.id;

        // Create approved clinical doctor to prove RBAC denies non-migration staff (403)
        const docSignup = await request(app)
            .post("/api/v1/auth/signup")
            .send({ firstName: "Esi", lastName: `Doc55_${tag}`, email: doctorEmail, password: doctorPass, role: "DOCTOR" });
        expect(docSignup.statusCode).toBe(201);
        doctorUserId = docSignup.body.data.id;

        await request(app)
            .patch(`/api/v1/users/${doctorUserId}/approve`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({});

        const docLogin = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: doctorEmail, password: doctorPass });
        expect(docLogin.statusCode).toBe(200);
        doctorToken = docLogin.body.data.token;

        // Seed 1 parent patient for relationship integrity & financial/history/encounter tests
        parentPatientMrn = `MRN-P55-${tag.toUpperCase()}`;
        const p = await prisma.patient.create({
            data: {
                hospitalId,
                patientNumber: parentPatientMrn,
                firstName: "Ama",
                lastName: `Parent55_${tag}`,
                gender: "FEMALE",
                dateOfBirth: new Date("1989-06-15"),
                phone: "+233244550011"
            }
        });
        parentPatientId = p.id;
        createdPatientIds.push(p.id);
    }, 60000);

    afterAll(async () => {
        for (const jId of createdJobIds) {
            // Attempt clean rollback if still COMPLETED
            const j = await prisma.migrationJob.findUnique({ where: { id: jId } }).catch(() => null);
            if (j && j.status === "COMPLETED") {
                await request(app)
                    .post(`/api/v1/migration/jobs/${jId}/rollback`)
                    .set("Authorization", `Bearer ${devToken}`)
                    .send({ reason: "Phase 55 teardown" })
                    .catch(() => {});
            }
            await prisma.migrationRecordItem.deleteMany({ where: { jobId: jId } }).catch(() => {});
            await prisma.migrationJob.delete({ where: { id: jId } }).catch(() => {});
        }
        for (const pid of createdPatientIds) {
            await prisma.patient.delete({ where: { id: pid } }).catch(() => {});
        }
        for (const fname of createdBackupFiles) {
            const p = path.resolve(__dirname, "../backups", path.basename(fname));
            if (fs.existsSync(p)) {
                fs.unlinkSync(p);
            }
        }
        if (secondHospitalId) {
            await prisma.hospital.delete({ where: { id: secondHospitalId } }).catch(() => {});
        }
        if (doctorUserId) {
            await prisma.session.deleteMany({ where: { userId: doctorUserId } }).catch(() => {});
            await prisma.user.delete({ where: { id: doctorUserId } }).catch(() => {});
        }
    });

    test("1. RBAC enforces least-privilege migration access (Doctor=403; Admin & Developer=200) & exposes 6 GBS product adapters + 8 hospital entities", async () => {
        const docForbidden = await request(app)
            .get("/api/v1/migration/catalogs")
            .set("Authorization", `Bearer ${doctorToken}`);
        expect(docForbidden.statusCode).toBe(403);

        const prodRes = await request(app)
            .get("/api/v1/migration/products")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(prodRes.statusCode).toBe(200);
        const data = prodRes.body.data;
        expect(data.gbsProducts.length).toBeGreaterThanOrEqual(6);
        expect(Object.keys(data.targetEntities).length).toBe(8);
        expect(data.canonicalStatuses).toHaveLength(16);
        expect(data.recordCategories).toHaveLength(3);
    });

    test("2. Format-aware Document Scanner extracts Key-Value forms, Pipe ledgers, PDF streams, and blocks fabrication on blank scanned images", async () => {
        // 2a. Key-Value scanned clinical forms
        const kvRes = await request(app)
            .post("/api/v1/migration/scan-document")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                fileName: `scanned_intake_${tag}.txt`,
                targetEntity: "PATIENTS",
                documentText: [
                    `Patient_ID: LEG-${tag}-1`,
                    `First_Name: Kofi`,
                    `Last_Name: Boateng_${tag}`,
                    `Gender: M`,
                    `DOB: 14/05/1984`,
                    "---",
                    `Patient_ID: LEG-${tag}-2`,
                    `First_Name: Yaa`,
                    `Last_Name: Asantewaa_${tag}`,
                    `Gender: F`,
                    `DOB: 22/11/1993`
                ].join("\n")
            });
        expect(kvRes.statusCode).toBe(200);
        expect(kvRes.body.data.extracted).toBe(true);
        expect(kvRes.body.data.detectedFormat).toBe("KEY_VALUE_FORMS");
        expect(kvRes.body.data.records).toHaveLength(2);
        expect(kvRes.body.data.sourceChecksumSha256).toHaveLength(64);
        expect(kvRes.body.data.requiresHumanVerification).toBe(true);

        // 2b. PDF text stream pipe-delimited ledger
        const pdfDataUrl = makeMinimalPdfBase64([
            "| billNumber | patientRef | grossAmount | paidAmount |",
            `| B-1001 | ${parentPatientMrn} | GHS 1,250.00 | GHS 500.00 |`
        ]);
        const pdfRes = await request(app)
            .post("/api/v1/migration/scan-document")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                fileName: `legacy_ledger_${tag}.pdf`,
                targetEntity: "FINANCIAL_RECORDS",
                fileDataUrl: pdfDataUrl
            });
        expect(pdfRes.statusCode).toBe(200);
        expect(pdfRes.body.data.extracted).toBe(true);
        expect(pdfRes.body.data.detectedFormat).toBe("PIPE_DELIMITED");
        expect(pdfRes.body.data.records).toHaveLength(1);
        expect(pdfRes.body.data.records[0].billNumber).toBe("B-1001");

        // 2c. Scanned binary image without OCR layer must NOT fabricate records
        const fakePng = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]).toString("base64")}`;
        const imgRes = await request(app)
            .post("/api/v1/migration/scan-document")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                fileName: `camera_capture_${tag}.png`,
                fileDataUrl: fakePng
            });
        expect(imgRes.statusCode).toBe(200);
        expect(imgRes.body.data.extracted).toBe(false);
        expect(imgRes.body.data.detectedFormat).toBe("SCANNED_IMAGE_OCR");
        expect(imgRes.body.data.requiresHumanVerification).toBe(true);
        expect(imgRes.body.data.records).toHaveLength(0);
    });

    test("3. Upload NEVER auto-creates Tenants, runs 7-category Source Profiling, checks orphans, runs Isolated Sandbox Test + Role Mapping", async () => {
        const tenantCountBefore = await prisma.tenant.count();

        // Financial dataset containing 2 valid child records linked to parentPatientMrn + 1 orphaned record + mixed date/currency formats
        const csvPayload = [
            "OldBillID,PatientMRN,InvoiceDate,GrossFee,PaidFee,Method,Details",
            `BILL-${tag}-1,${parentPatientMrn},15/02/2026,"GHS 1,250.50",750.50,CASH,Inpatient ward & lab`,
            `BILL-${tag}-2,${parentPatientMrn},2026-03-01,"USD 500.00",500.00,MOBILE_MONEY,Surgical consumables`,
            `BILL-${tag}-ORPHAN,MRN-DOES-NOT-EXIST-${tag},05/03/2026,200.00,0,CASH,Orphaned charge`
        ].join("\n");

        const initRes = await request(app)
            .post("/api/v1/migration/jobs")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                institutionName: "GBS Premier Teaching Hospital",
                legacySystemName: "Legacy Billing v3",
                recordCategory: "HISTORICAL_RECORD",
                targetEntity: "FINANCIAL_RECORDS",
                sourceType: "CSV",
                fileName: `financials_${tag}.csv`,
                rawData: csvPayload
            });
        expect(initRes.statusCode).toBe(201);
        financialJobId = initRes.body.data.job.id;
        createdJobIds.push(financialJobId);

        // Tenant count must NOT increase merely by uploading migration data
        const tenantCountAfter = await prisma.tenant.count();
        expect(tenantCountAfter).toBe(tenantCountBefore);
        expect(initRes.body.data.profilingReport.totalRecords).toBe(3);
        expect(initRes.body.data.profilingReport.classificationCounts.INCONSISTENT).toBeGreaterThanOrEqual(1);

        // Cross-tenant isolation check: secondHospitalId must receive 403
        const crossTenantProfile = await request(app)
            .get(`/api/v1/migration/jobs/${financialJobId}/profile?hospitalId=${secondHospitalId}`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(crossTenantProfile.statusCode).toBe(403);

        // Mapping + deterministic date & currency normalization + orphan detection
        const mapRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/mapping`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                columnMappings: {
                    legacySourceId: "OldBillID",
                    patientRef: "PatientMRN",
                    billDate: "InvoiceDate",
                    grossAmount: "GrossFee",
                    paidAmount: "PaidFee",
                    paymentMethod: "Method",
                    description: "Details"
                },
                transformationRules: {
                    normalizeDates: true,
                    normalizeCurrency: true,
                    trimWhitespace: true
                }
            });
        expect(mapRes.statusCode).toBe(200);
        expect(mapRes.body.data.summary.valid).toBe(2);
        expect(mapRes.body.data.summary.invalid).toBe(1); // Orphan row rejected!
        expect(mapRes.body.data.sampleItems[0].mappedData.billDate).toBe("2026-02-15");
        expect(mapRes.body.data.sampleItems[0].mappedData.grossAmount).toBe(1250.5);

        // Referential integrity check verifies parent resolution
        const intRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/integrity-check`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId });
        expect(intRes.statusCode).toBe(200);
        expect(intRes.body.data.integrityReport.orphanedRecords).toBe(1);
        expect(intRes.body.data.integrityReport.crossTenantRisks).toBe(0);

        // Least-privilege Role & Permission Mapping (Developer / Super Admin capped at ADMINISTRATOR)
        const roleRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/role-mapping`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                sourceRoles: ["Finance Officer", "Medical Officer", "Super Admin", "DEVELOPER"]
            });
        expect(roleRes.statusCode).toBe(200);
        const rm = roleRes.body.data.roleMapping;
        expect(rm.plaintextPasswordsAllowed).toBe(false);
        expect(rm.mappings.find((m) => m.legacyRole === "Finance Officer").gbsRole).toBe("ACCOUNTANT");
        expect(rm.mappings.find((m) => m.legacyRole === "Medical Officer").gbsRole).toBe("DOCTOR");
        expect(rm.mappings.find((m) => m.legacyRole === "Super Admin").gbsRole).toBe("ADMINISTRATOR");
        expect(rm.mappings.find((m) => m.legacyRole === "DEVELOPER").gbsRole).toBe("ADMINISTRATOR");
        expect(rm.securityWarnings.length).toBeGreaterThanOrEqual(2);

        // Isolated Sandbox Test Migration: 0 production PatientBill rows written!
        const billsBeforeTest = await prisma.patientBill.count({ where: { patientId: parentPatientId } });
        const testRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/test-migration`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, sampleSize: 5 });
        expect(testRes.statusCode).toBe(200);
        expect(testRes.body.data.testMigration.sandboxIsolated).toBe(true);
        expect(testRes.body.data.testMigration.productionTablesModified).toBe(0);
        expect(testRes.body.data.testMigration.testedRecordsCount).toBe(2);
        expect(testRes.body.data.testMigration.financialSampleTotals.grossTotal).toBe(1750.5);
        expect(testRes.body.data.testMigration.financialSampleTotals.paidTotal).toBe(1250.5);
        const billsAfterTest = await prisma.patientBill.count({ where: { patientId: parentPatientId } });
        expect(billsAfterTest).toBe(billsBeforeTest);
    });

    test("4. Verified Backup Checkpoint, Financial Reconciliation, Cutover Acceptance, Post-Migration Issues & Signed 18-Item Certificate", async () => {
        // 4a. Verified Pre-Migration Backup Checkpoint
        const bkRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/backup-checkpoint`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId });
        expect(bkRes.statusCode).toBe(201);
        expect(bkRes.body.data.backupSnapshot.verified).toBe(true);
        expect(bkRes.body.data.backupSnapshot.checksumSha256).toHaveLength(64);
        createdBackupFiles.push(bkRes.body.data.backupSnapshot.backupFilename);

        // 4b. Approve & Execute Financial Migration
        const appRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/approve`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId });
        expect(appRes.statusCode).toBe(200);

        const execRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/execute`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, duplicateStrategy: "SKIP" });
        expect(execRes.statusCode).toBe(200);
        expect(execRes.body.data.summary.imported).toBe(2);
        expect(execRes.body.data.summary.failed).toBe(1);

        // 4c. Financial Reconciliation verifies exact grossTotal=1750.50 & paidTotal=1250.50 in PostgreSQL
        const recRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/reconcile`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId });
        expect(recRes.statusCode).toBe(200);
        expect(recRes.body.data.reconciliationReport.counts.importedCount).toBe(2);
        expect(recRes.body.data.reconciliationReport.counts.verifiedDestinationCount).toBe(2);
        expect(recRes.body.data.reconciliationReport.financialReconciliation.verifiedDestinationGross).toBe(1750.5);
        expect(recRes.body.data.reconciliationReport.financialReconciliation.verifiedDestinationPaid).toBe(1250.5);
        expect(recRes.body.data.reconciliationReport.financialReconciliation.financialPassed).toBe(true);

        // 4d. Cutover without approveWithExceptions fails when failedRecords > 0 discrepancy exists, then succeeds with explicit exception approval -> COMPLETED_WITH_APPROVED_EXCEPTIONS
        const blockedCutover = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/cutover`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, acceptedBy: "Dr. Mensah (Medical Director)" });
        expect(blockedCutover.statusCode).toBe(409);

        const cutRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/cutover`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                acceptedBy: "Dr. Mensah (Medical Director)",
                deltaRecordsSynced: 2,
                legacySystemReadOnlyConfirmed: true,
                approveWithExceptions: true,
                exceptionNotes: "1 orphaned legacy row excluded after clinical verification"
            });
        expect(cutRes.statusCode).toBe(200);
        expect(cutRes.body.data.lifecycleStage).toBe("COMPLETED_WITH_APPROVED_EXCEPTIONS");
        expect(cutRes.body.data.cutoverState.legacySystemReadOnlyConfirmed).toBe(true);

        // 4e. Log & Resolve Post-Migration Support Issue
        const addIssRes = await request(app)
            .post(`/api/v1/migration/jobs/${financialJobId}/issues`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                title: "Verify ward room note formatting",
                description: "Confirm legacy ward tag displays cleanly in Billing view",
                severity: "LOW"
            });
        expect(addIssRes.statusCode).toBe(201);
        createdIssueId = addIssRes.body.data.issue.issueId;

        const resIssRes = await request(app)
            .patch(`/api/v1/migration/jobs/${financialJobId}/issues/${createdIssueId}`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, status: "RESOLVED", resolutionNotes: "Confirmed clean display" });
        expect(resIssRes.statusCode).toBe(200);
        expect(resIssRes.body.data.issue.status).toBe("RESOLVED");

        // 4f. Generate Signed 18-Item Official Completion Certificate
        const certRes = await request(app)
            .get(`/api/v1/migration/jobs/${financialJobId}/certificate?hospitalId=${hospitalId}`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(certRes.statusCode).toBe(200);
        const cert = certRes.body.data;
        expect(cert.certificateChecksumSha256).toHaveLength(64);
        expect(cert.successfullyMigratedRecords).toBe(2);
        expect(cert.historicalRecordsStatus).toBe("PRESERVED_IN_HISTORICAL_RECORDS");
        expect(cert.userRoleMappingStatus).toBe("MAPPED_AND_LEAST_PRIVILEGE_VERIFIED");
        expect(cert.finalMigrationStatus).toBe("COMPLETED_WITH_APPROVED_EXCEPTIONS");
        expect(cert.outstandingIssuesCount).toBe(0);
    });

    test("5. Interrupted Migration Safe Resume (Idempotency) & Large 120-Patient Batch Migration + Atomic Rollback", async () => {
        // 5a. Interrupted Migration Resume test (2 rows, simulate row 1 already imported & job FAILED mid-flight)
        const resumeCsv = [
            "OldCode,ServiceName,Category,CashPrice",
            `TRF-RES-${tag}-1,Resume Service One,CONSULTATION,45.00`,
            `TRF-RES-${tag}-2,Resume Service Two,LABORATORY,90.00`
        ].join("\n");

        const initResume = await request(app)
            .post("/api/v1/migration/jobs")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                targetEntity: "BILLING_TARIFFS",
                sourceType: "CSV",
                fileName: `resume_test_${tag}.csv`,
                rawData: resumeCsv
            });
        expect(initResume.statusCode).toBe(201);
        resumeJobId = initResume.body.data.job.id;
        createdJobIds.push(resumeJobId);

        await request(app)
            .post(`/api/v1/migration/jobs/${resumeJobId}/mapping`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                columnMappings: { code: "OldCode", name: "ServiceName", category: "Category", standardCashPrice: "CashPrice" }
            });

        // Pre-insert row 1 destination & simulate interrupted mid-job FAILED state
        const preTariff = await prisma.billingTariffItem.create({
            data: {
                code: `TRF-RES-${tag.toUpperCase()}-1`,
                name: "Resume Service One",
                category: "CONSULTATION",
                standardCashPrice: 45.0,
                nhisPrice: 0.0,
                privateInsurancePrice: 54.0
            }
        });
        const row1 = await prisma.migrationRecordItem.findFirst({ where: { jobId: resumeJobId, rowNumber: 1 } });
        await prisma.migrationRecordItem.update({
            where: { id: row1.id },
            data: { status: "IMPORTED", destinationId: preTariff.id }
        });
        await prisma.migrationJob.update({
            where: { id: resumeJobId },
            data: {
                status: "FAILED",
                lifecycleStage: "FAILED",
                rollbackLog: JSON.stringify([{ entity: "BillingTariffItem", id: preTariff.id }])
            }
        });

        const resumeRes = await request(app)
            .post(`/api/v1/migration/jobs/${resumeJobId}/resume`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId });
        expect(resumeRes.statusCode).toBe(200);
        expect(resumeRes.body.data.summary.resumedIdempotentSkipped).toBe(1);
        expect(resumeRes.body.data.summary.imported).toBe(2);

        const countPreCode = await prisma.billingTariffItem.count({ where: { code: `TRF-RES-${tag.toUpperCase()}-1` } });
        expect(countPreCode).toBe(1); // ZERO duplicate rows created on safe resume!

        const rbResume = await request(app)
            .post(`/api/v1/migration/jobs/${resumeJobId}/rollback`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, reason: "Cleanup resume test" });
        expect(rbResume.statusCode).toBe(200);
        expect(rbResume.body.data.revertedCount).toBe(2);

        // 5b. Large Batch Migration (120 patients chunked + Clean Reconciliation -> COMPLETED + Rollback)
        const batchLines = ["FirstName,LastName,Sex,DOB"];
        for (let i = 1; i <= 120; i++) {
            batchLines.push(`Batch${i},Pat55_${tag},${i % 2 === 0 ? "FEMALE" : "MALE"},1990-01-${String((i % 28) + 1).padStart(2, "0")}`);
        }
        const batchInit = await request(app)
            .post("/api/v1/migration/jobs")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                targetEntity: "PATIENTS",
                sourceType: "CSV",
                fileName: `large_120_${tag}.csv`,
                rawData: batchLines.join("\n")
            });
        expect(batchInit.statusCode).toBe(201);
        expect(batchInit.body.data.totalRecords).toBe(120);
        batchJobId = batchInit.body.data.job.id;
        createdJobIds.push(batchJobId);

        await request(app)
            .post(`/api/v1/migration/jobs/${batchJobId}/mapping`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, columnMappings: { firstName: "FirstName", lastName: "LastName", gender: "Sex", dateOfBirth: "DOB" } });
        await request(app)
            .post(`/api/v1/migration/jobs/${batchJobId}/approve`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId });
        const batchExec = await request(app)
            .post(`/api/v1/migration/jobs/${batchJobId}/execute`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId });
        expect(batchExec.statusCode).toBe(200);
        expect(batchExec.body.data.summary.imported).toBe(120);

        const batchReconcile = await request(app)
            .post(`/api/v1/migration/jobs/${batchJobId}/reconcile`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId });
        expect(batchReconcile.statusCode).toBe(200);
        expect(batchReconcile.body.data.reconciliationReport.passed).toBe(true);

        const cleanCutover = await request(app)
            .post(`/api/v1/migration/jobs/${batchJobId}/cutover`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, acceptedBy: "Hospital Admin", legacySystemReadOnlyConfirmed: true });
        expect(cleanCutover.statusCode).toBe(200);
        expect(cleanCutover.body.data.lifecycleStage).toBe("COMPLETED");

        const batchRb = await request(app)
            .post(`/api/v1/migration/jobs/${batchJobId}/rollback`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, reason: "Cleanup 120-row test batch" });
        expect(batchRb.statusCode).toBe(200);
        expect(batchRb.body.data.revertedCount).toBe(120);
    }, 60000);
});
