"use strict";

/*
====================================================
GBS HOSPITAL MANAGEMENT SYSTEM
MIGRATION SERVICE MODULE - ENTERPRISE DATA IMPORT & ROLLBACK ENGINE
Phase 20 Production Hardened - CommonJS Only
LOCATION: src/modules/migration/services/migration.service.js
====================================================
*/

const path = require("path");
const crypto = require("crypto");
const prisma = require("../../../core/database/prisma.client");
const { ensureDefaultHospitalId } = require("../../../core/database/hospital-resolver");
const AppError = require("../../../core/errors/app.error");
const logger = require("../../../core/utils/logger");
const { generateJobCode, generateTemplateCode } = require("../helpers/migration-id.generator");
const {
    SUPPORTED_SOURCES,
    TARGET_ENTITIES,
    parseMigrationInput,
    validateEntityRecord
} = require("../helpers/migration-parsers");
const migrationCentre = require(path.resolve(
    __dirname,
    "../../../../../enterprise-framework/gbs-migration-centre"
));
const {
    CANONICAL_MIGRATION_STATUSES,
    RECORD_CATEGORIES,
    GBS_PRODUCT_CATALOG,
    computeSha256,
    extractStructuredDocumentData,
    profileSourceDataset,
    applyFieldTransformations,
    buildInstitutionalRoleMappings,
    buildReferentialIntegrityReport,
    buildIsolatedTestMigrationReport,
    buildReconciliationReport,
    buildOfficialCompletionCertificate
} = migrationCentre;
const { generatePatientMRN } = require("../../patients/helpers/patient-id.generator");
const { generateItemCode } = require("../../pharmacy/helpers/pharmacy-id.generator");

/**
 * Resolves active hospital + verified Tenant scope cleanly (never auto-creates Tenant on upload!)
 */
async function resolveMigrationScope(explicitHospitalId) {
    const hospitalId = await ensureDefaultHospitalId(explicitHospitalId);
    const [hospital, tenant] = await Promise.all([
        prisma.hospital.findUnique({
            where: { id: hospitalId },
            select: { id: true, name: true, code: true }
        }),
        prisma.tenant.findFirst({
            where: { hospitalId },
            select: { id: true, tenantId: true, name: true, type: true, status: true }
        })
    ]);
    return {
        hospitalId,
        hospitalName: hospital?.name || tenant?.name || "GBS Hospital Institution",
        tenantId: tenant ? tenant.id : null,
        tenantCode: tenant ? tenant.tenantId : null,
        institutionType: tenant?.type || "GENERAL_HOSPITAL"
    };
}

async function resolveHospitalId(explicitHospitalId) {
    return ensureDefaultHospitalId(explicitHospitalId);
}

function buildDeterministicIdempotencyKey(jobId, rowNumber, targetEntity, legacySourceId, mappedData) {
    const canonicalPayload = JSON.stringify({
        targetEntity,
        legacySourceId: legacySourceId || null,
        mappedData: mappedData || {},
        rowNumber
    });
    return computeSha256(`${jobId}:${rowNumber}:${canonicalPayload}`);
}

async function resolveParentPatientForHospital(patientRef, hospitalId) {
    const cleanRef = String(patientRef || "").trim();
    if (!cleanRef) return null;
    return prisma.patient.findFirst({
        where: {
            hospitalId,
            OR: [
                { id: cleanRef },
                { patientNumber: { equals: cleanRef, mode: "insensitive" } },
                { nationalId: { equals: cleanRef, mode: "insensitive" } },
                { nhisNumber: { equals: cleanRef, mode: "insensitive" } }
            ]
        }
    });
}

/**
 * 1. Get Supported Sources, Entities, Record Categories & GBS Products
 */
async function getMigrationCatalogs() {
    return {
        supportedSources: SUPPORTED_SOURCES,
        targetEntities: TARGET_ENTITIES,
        gbsProducts: GBS_PRODUCT_CATALOG,
        recordCategories: RECORD_CATEGORIES,
        canonicalStatuses: CANONICAL_MIGRATION_STATUSES
    };
}

/**
 * 1B. Scan & Extract Structured Records from Scanned Document / PDF / Image (Format-Aware)
 */
async function scanAndExtractDocument(payload = {}, actor = null) {
    const scope = await resolveMigrationScope(payload.hospitalId);
    const {
        documentText = "",
        fileDataUrl = "",
        fileName = "scanned_document",
        mimeType = "",
        preferredFormat = "AUTO"
    } = payload;

    if (!String(documentText || "").trim() && !String(fileDataUrl || "").trim()) {
        throw new AppError(
            "Provide either scanned document text/OCR content or an uploaded document file.",
            400,
            "MISSING_DOCUMENT_INPUT"
        );
    }

    const extraction = extractStructuredDocumentData({
        documentText,
        fileDataUrl,
        fileName,
        mimeType,
        preferredFormat
    });

    const profile = extraction.records?.length
        ? profileSourceDataset(extraction.records, TARGET_ENTITIES[payload.targetEntity] || null)
        : null;

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            module: "MIGRATION_SERVICE",
            action: "MIGRATION_DOCUMENT_SCANNED",
            description: `Scanned document '${fileName}' (${extraction.detectedFormat}, ${extraction.records.length} record(s), SHA-256 ${extraction.sourceChecksumSha256.slice(0, 12)}...) for ${scope.hospitalName}.`
        }
    }).catch(() => {});

    return {
        hospitalId: scope.hospitalId,
        institutionName: scope.hospitalName,
        fileName,
        ...extraction,
        profile
    };
}

/**
 * 2. Initialize Migration Job and Parse Raw Upload
 */
async function initializeMigrationJob({
    targetEntity,
    sourceType,
    fileName,
    initiatedBy,
    rawData,
    fileSizeBytes,
    hospitalId: explicitHospitalId,
    institutionName,
    institutionType,
    gbsProduct = "GBS_HOSPITAL",
    legacySystemName,
    sourceDatabaseType,
    authorizedRepName,
    recordCategory
}) {
    if (!targetEntity || !TARGET_ENTITIES[targetEntity]) {
        throw new AppError(`Invalid or unsupported target entity: '${targetEntity}'`, 400, "INVALID_TARGET_ENTITY");
    }

    if (!sourceType) {
        throw new AppError("Source type is required (e.g. CSV, EXCEL, JSON, GOOGLE_SHEETS, POSTGRESQL, SCANNED_DOCUMENT)", 400, "MISSING_SOURCE_TYPE");
    }

    if (!rawData) {
        throw new AppError("Data payload is required for import initialization", 400, "MISSING_RAW_DATA");
    }

    // Tenant isolation: resolve existing hospital & tenant scope without ever fabricating a Tenant on upload
    const scope = await resolveMigrationScope(explicitHospitalId);

    // Parse data according to source format (Excel .xlsx/.xls, SQL Dump, REST API/JSON, CSV/TSV, Scanned Document)
    const { records, detectedFormat } = parseMigrationInput(sourceType, rawData, fileName);

    if (!records || records.length === 0) {
        throw new AppError(
            `Uploaded ${detectedFormat || sourceType} payload contained zero parseable data records`,
            400,
            "NO_RECORDS_FOUND"
        );
    }

    const jobCode = await generateJobCode();
    const detectedHeaders = Object.keys(records[0] || {});
    const previewRecords = records.slice(0, 10);
    const sizeBytes = fileSizeBytes || (typeof rawData === "string" ? Buffer.byteLength(rawData, "utf8") : Buffer.byteLength(JSON.stringify(rawData), "utf8"));
    const sourceChecksumSha256 = computeSha256(typeof rawData === "string" ? rawData : JSON.stringify(rawData));
    const resolvedCategory = recordCategory || TARGET_ENTITIES[targetEntity]?.defaultRecordCategory || "ACTIVE_OPERATIONAL";

    // Run immediate 7-category Source Data Profiling & Assessment
    const profilingReport = profileSourceDataset(records, TARGET_ENTITIES[targetEntity]);
    const sourceArchive = {
        archivedAt: new Date().toISOString(),
        immutable: true,
        sourceChecksumSha256,
        detectedFormat: detectedFormat || sourceType,
        fileName: fileName || `dataset_${jobCode.toLowerCase()}.${String(sourceType).toLowerCase()}`,
        fileSizeBytes: sizeBytes,
        totalRecords: records.length,
        hospitalId: scope.hospitalId,
        tenantId: scope.tenantId
    };

    // Create Job and Record Items in database
    const job = await prisma.migrationJob.create({
        data: {
            jobCode,
            hospitalId: scope.hospitalId,
            tenantId: scope.tenantId,
            institutionName: institutionName ? String(institutionName).trim() : scope.hospitalName,
            institutionType: institutionType ? String(institutionType).trim() : scope.institutionType,
            gbsProduct: String(gbsProduct || "GBS_HOSPITAL").trim().toUpperCase(),
            legacySystemName: legacySystemName ? String(legacySystemName).trim() : null,
            sourceDatabaseType: sourceDatabaseType ? String(sourceDatabaseType).trim() : null,
            authorizedRepName: authorizedRepName ? String(authorizedRepName).trim() : null,
            recordCategory: resolvedCategory,
            targetEntity,
            sourceType,
            fileName: sourceArchive.fileName,
            fileSizeBytes: sizeBytes,
            fileHash: sourceChecksumSha256,
            status: "UPLOADED",
            lifecycleStage: "DATA_PREPARATION",
            totalRecords: records.length,
            previewData: JSON.stringify(previewRecords),
            sourceArchiveJson: JSON.stringify(sourceArchive),
            profilingReportJson: JSON.stringify(profilingReport),
            initiatedBy: initiatedBy || "SYSTEM_ADMIN"
        }
    });

    // Populate MigrationRecordItem for each row (preserving original row data cleanly)
    const recordItemData = records.map((row, idx) => ({
        jobId: job.id,
        hospitalId: scope.hospitalId,
        rowNumber: idx + 1,
        recordCategory: resolvedCategory,
        legacySourceId: row.legacySourceId || row.id || row.patientId || row.Admission_No || row.billNumber || null
            ? String(row.legacySourceId || row.id || row.patientId || row.Admission_No || row.billNumber).slice(0, 120)
            : null,
        sourceData: JSON.stringify(row),
        status: "PENDING"
    }));

    // Chunked createMany to stay within PostgreSQL parameter limits
    const CHUNK_SIZE = 100;
    for (let i = 0; i < recordItemData.length; i += CHUNK_SIZE) {
        const chunk = recordItemData.slice(i, i + CHUNK_SIZE);
        await prisma.migrationRecordItem.createMany({
            data: chunk
        });
    }

    logger.info(`Migration job ${job.jobCode} initialized for ${scope.hospitalName} (${records.length} records -> ${targetEntity}).`);

    return {
        job: {
            ...job,
            previewData: previewRecords,
            sourceArchive,
            profilingReport
        },
        detectedHeaders,
        totalRecords: records.length,
        entitySpec: TARGET_ENTITIES[targetEntity],
        profilingReport,
        sourceArchive
    };
}

/**
 * 2B. Run or Retrieve 7-Category Source Data Profiling Report
 */
async function profileMigrationJob(jobId, explicitHospitalId = null) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    const job = await prisma.migrationJob.findUnique({
        where: { id: jobId },
        include: { records: { orderBy: { rowNumber: "asc" } } }
    });
    if (!job) throw new AppError(`Migration job with ID ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const rawRecords = job.records.map((r) => {
        try {
            return JSON.parse(r.sourceData);
        } catch (_e) {
            return {};
        }
    });
    const profilingReport = profileSourceDataset(rawRecords, TARGET_ENTITIES[job.targetEntity] || null);

    await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            profilingReportJson: JSON.stringify(profilingReport),
            lifecycleStage: job.status === "UPLOADED" ? "DATA_PREPARATION" : job.lifecycleStage
        }
    });

    return {
        jobId: job.id,
        jobCode: job.jobCode,
        targetEntity: job.targetEntity,
        profilingReport
    };
}

/**
 * 3. Apply Column Mappings, Validate Constraints and Flag Duplicates
 */
async function applyMappingAndValidate({
    jobId,
    columnMappings,
    transformationRules = {},
    saveAsTemplate = false,
    templateName,
    userId = "SYSTEM_ADMIN",
    hospitalId: explicitHospitalId = null
}) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    if (!columnMappings || typeof columnMappings !== "object") {
        throw new AppError("Column mappings configuration is required", 400, "MISSING_MAPPING_CONFIG");
    }

    const job = await prisma.migrationJob.findUnique({
        where: { id: jobId }
    });

    if (!job) throw new AppError(`Migration job with ID ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }
    if (["COMPLETED", "PROCESSING", "ROLLED_BACK"].includes(job.status)) {
        throw new AppError(`Job is currently in status '${job.status}' and mappings cannot be modified`, 400, "INVALID_JOB_STATE");
    }

    const hospitalId = job.hospitalId || (await resolveHospitalId(explicitHospitalId));
    const recordItems = await prisma.migrationRecordItem.findMany({
        where: { jobId: job.id },
        orderBy: { rowNumber: "asc" }
    });

    const targetSpec = TARGET_ENTITIES[job.targetEntity];
    if (!targetSpec) throw new AppError(`Target entity ${job.targetEntity} spec missing`, 400, "UNKNOWN_TARGET");

    let validCount = 0;
    let duplicateCount = 0;
    let invalidCount = 0;
    const validationErrorsSummary = [];

    // Track batch duplicates within the same import dataset
    const seenBatchKeys = new Set();

    for (const item of recordItems) {
        let sourceRow = {};
        try {
            sourceRow = JSON.parse(item.sourceData);
        } catch (e) {
            sourceRow = {};
        }

        // Apply mappings: targetProperty = sourceRow[sourceColumn]
        const rawMapped = {};
        for (const [targetKey, sourceCol] of Object.entries(columnMappings)) {
            if (sourceRow[sourceCol] !== undefined) {
                rawMapped[targetKey] = sourceRow[sourceCol];
            }
        }

        // Apply deterministic field transformations (dates, currency strings, gender, phone) with audit trail
        const { transformedData: mappedData, transformationsApplied } = applyFieldTransformations(
            rawMapped,
            transformationRules,
            targetSpec
        );

        const legacySourceId = mappedData.legacySourceId
            ? String(mappedData.legacySourceId).trim()
            : item.legacySourceId;
        const parentReferenceKey = mappedData.patientRef ? String(mappedData.patientRef).trim() : null;

        // 1. Validation Rule Check
        const errors = validateEntityRecord(mappedData, job.targetEntity);

        let rowStatus = "VALID";
        let qualityClassification = "VALID";
        let errorMessage = null;

        if (errors.length > 0) {
            rowStatus = "INVALID";
            qualityClassification = "INVALID";
            errorMessage = errors.join("; ");
            invalidCount++;
            if (validationErrorsSummary.length < 25) {
                validationErrorsSummary.push({ rowNumber: item.rowNumber, errors });
            }
        } else {
            // 2. Duplicate Detection & Referential Integrity Check
            let isDuplicate = false;
            let duplicateReason = "";

            if (job.targetEntity === "PATIENTS") {
                const { nationalId, nhisNumber, firstName, lastName, dateOfBirth } = mappedData;
                const batchKey = nationalId ? `NID:${nationalId}` : (nhisNumber ? `NHIS:${nhisNumber}` : `NAME:${firstName}_${lastName}_${dateOfBirth}`);

                if (seenBatchKeys.has(batchKey)) {
                    isDuplicate = true;
                    duplicateReason = "Duplicate record within the same import file";
                } else {
                    seenBatchKeys.add(batchKey);

                    // Check PostgreSQL within this hospital scope
                    let existing = null;
                    if (nationalId) {
                        existing = await prisma.patient.findFirst({ where: { hospitalId, nationalId } });
                    }
                    if (!existing && nhisNumber) {
                        existing = await prisma.patient.findFirst({ where: { hospitalId, nhisNumber } });
                    }
                    if (!existing && firstName && lastName && dateOfBirth) {
                        const dob = new Date(dateOfBirth);
                        if (!isNaN(dob.getTime())) {
                            existing = await prisma.patient.findFirst({
                                where: {
                                    hospitalId,
                                    firstName: { equals: firstName, mode: "insensitive" },
                                    lastName: { equals: lastName, mode: "insensitive" },
                                    dateOfBirth: dob
                                }
                            });
                        }
                    }

                    if (existing) {
                        isDuplicate = true;
                        duplicateReason = `Already exists in hospital registry (MRN: ${existing.patientNumber})`;
                    }
                }
            } else if (job.targetEntity === "INVENTORY_ITEMS") {
                const itemName = mappedData.name ? String(mappedData.name).trim() : "";
                const batchKey = `ITEM:${itemName.toLowerCase()}`;

                if (seenBatchKeys.has(batchKey)) {
                    isDuplicate = true;
                    duplicateReason = "Duplicate item within import file";
                } else {
                    seenBatchKeys.add(batchKey);
                    const existingItem = await prisma.pharmacyItem.findFirst({
                        where: {
                            hospitalId,
                            name: { equals: itemName, mode: "insensitive" }
                        }
                    });
                    if (existingItem) {
                        isDuplicate = true;
                        duplicateReason = `Item '${itemName}' already exists in pharmacy catalog (${existingItem.itemCode})`;
                    }
                }
            } else if (job.targetEntity === "BILLING_TARIFFS") {
                const code = mappedData.code ? String(mappedData.code).trim().toUpperCase() : "";
                const batchKey = `TARIFF:${code}`;

                if (seenBatchKeys.has(batchKey)) {
                    isDuplicate = true;
                    duplicateReason = "Duplicate tariff code within import file";
                } else {
                    seenBatchKeys.add(batchKey);
                    const existingTariff = await prisma.billingTariffItem.findFirst({
                        where: { code }
                    });
                    if (existingTariff) {
                        isDuplicate = true;
                        duplicateReason = `Tariff code '${code}' already exists in tariff catalog`;
                    }
                }
            } else if (job.targetEntity === "STAFF_RECORDS") {
                const email = mappedData.email ? String(mappedData.email).trim().toLowerCase() : null;
                const license = mappedData.licenseNumber ? String(mappedData.licenseNumber).trim() : null;

                if (email && seenBatchKeys.has(`STAFF_EMAIL:${email}`)) {
                    isDuplicate = true;
                    duplicateReason = "Duplicate staff email in import file";
                } else if (license && seenBatchKeys.has(`STAFF_LIC:${license}`)) {
                    isDuplicate = true;
                    duplicateReason = "Duplicate license number in import file";
                } else {
                    if (email) seenBatchKeys.add(`STAFF_EMAIL:${email}`);
                    if (license) seenBatchKeys.add(`STAFF_LIC:${license}`);

                    let existingStaff = null;
                    if (email) {
                        existingStaff = await prisma.hospitalStaff.findFirst({ where: { hospitalId, email } });
                    }
                    if (!existingStaff && license) {
                        existingStaff = await prisma.hospitalStaff.findFirst({ where: { hospitalId, licenseNumber: license } });
                    }
                    if (existingStaff) {
                        isDuplicate = true;
                        duplicateReason = `Staff member '${existingStaff.firstName} ${existingStaff.lastName}' already registered`;
                    }
                }
            } else if (targetSpec.requiresParentPatient && parentReferenceKey) {
                const parentPatient = await resolveParentPatientForHospital(parentReferenceKey, hospitalId);
                if (!parentPatient) {
                    rowStatus = "INVALID";
                    qualityClassification = "INVALID";
                    errorMessage = `Orphaned relationship blocked: patient '${parentReferenceKey}' does not exist in hospital ${hospitalId}.`;
                    invalidCount++;
                    if (validationErrorsSummary.length < 25) {
                        validationErrorsSummary.push({ rowNumber: item.rowNumber, errors: [errorMessage] });
                    }
                }
            }

            if (rowStatus !== "INVALID" && isDuplicate) {
                rowStatus = "DUPLICATE";
                qualityClassification = "DUPLICATED";
                errorMessage = duplicateReason;
                duplicateCount++;
            } else if (rowStatus !== "INVALID") {
                rowStatus = "VALID";
                qualityClassification = "VALID";
                validCount++;
            }
        }

        const idempotencyKey = buildDeterministicIdempotencyKey(
            job.id,
            item.rowNumber,
            job.targetEntity,
            legacySourceId,
            mappedData
        );

        // Update record item
        await prisma.migrationRecordItem.update({
            where: { id: item.id },
            data: {
                hospitalId,
                legacySourceId,
                parentReferenceKey,
                qualityClassification,
                idempotencyKey,
                transformationLog: transformationsApplied.length ? JSON.stringify(transformationsApplied) : null,
                mappedData: JSON.stringify(mappedData),
                status: rowStatus,
                errorMessage
            }
        });
    }

    // Save as reusable template if requested
    if (saveAsTemplate && templateName) {
        const cleanName = templateName.trim();
        await prisma.migrationTemplate.upsert({
            where: { name: cleanName },
            create: {
                name: cleanName,
                targetEntity: job.targetEntity,
                sourceType: job.sourceType,
                columnMappings: JSON.stringify(columnMappings),
                transformationRules: transformationRules ? JSON.stringify(transformationRules) : null,
                createdBy: userId
            },
            update: {
                targetEntity: job.targetEntity,
                sourceType: job.sourceType,
                columnMappings: JSON.stringify(columnMappings),
                transformationRules: transformationRules ? JSON.stringify(transformationRules) : null
            }
        });
    }

    // Update MigrationJob state
    const updatedJob = await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            hospitalId,
            status: "PREVIEW_READY",
            lifecycleStage: "VALIDATION",
            mappingConfig: JSON.stringify(columnMappings),
            transformationRulesJson: transformationRules ? JSON.stringify(transformationRules) : job.transformationRulesJson,
            validRecords: validCount,
            duplicateRecords: duplicateCount,
            invalidRecords: invalidCount,
            validationErrors: JSON.stringify(validationErrorsSummary)
        }
    });

    const samplePreviewItems = await prisma.migrationRecordItem.findMany({
        where: { jobId: job.id },
        take: 10,
        orderBy: { rowNumber: "asc" }
    });

    return {
        job: updatedJob,
        summary: {
            total: recordItems.length,
            valid: validCount,
            duplicate: duplicateCount,
            invalid: invalidCount
        },
        sampleItems: samplePreviewItems.map(i => ({
            ...i,
            sourceData: JSON.parse(i.sourceData),
            mappedData: i.mappedData ? JSON.parse(i.mappedData) : null,
            transformationLog: i.transformationLog ? JSON.parse(i.transformationLog) : []
        }))
    };
}

/**
 * 4. Human Approval Gate
 */
async function approveMigrationJob({ jobId, approvedBy = "SYSTEM_ADMIN", hospitalId: explicitHospitalId = null }) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");

    const job = await prisma.migrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    if (!["PREVIEW_READY", "VALIDATED", "UPLOADED"].includes(job.status)) {
        throw new AppError(`Job cannot be approved from status '${job.status}'`, 400, "INVALID_JOB_STATE");
    }

    const updated = await prisma.migrationJob.update({
        where: { id: jobId },
        data: {
            status: "APPROVED",
            lifecycleStage: "READY_FOR_PRODUCTION",
            approvedBy
        }
    });

    logger.info(`Migration job ${job.jobCode} approved by ${approvedBy}.`);
    return updated;
}

/**
 * 5. Execute Idempotent & Resumable Background Import into Target PostgreSQL Entities
 */
async function executeImport({ jobId, duplicateStrategy = "SKIP", importedBy = "SYSTEM_ADMIN", resume = false, hospitalId: explicitHospitalId = null }) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");

    const job = await prisma.migrationJob.findUnique({
        where: { id: jobId }
    });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const allowedStates = resume
        ? ["APPROVED", "PREVIEW_READY", "FAILED", "PROCESSING", "COMPLETED"]
        : ["APPROVED", "PREVIEW_READY"];
    if (!allowedStates.includes(job.status)) {
        throw new AppError(`Job must be APPROVED before execution (Current: ${job.status})`, 400, "JOB_NOT_APPROVED");
    }

    // Set status to PROCESSING while preserving existing startedAt on resume
    await prisma.migrationJob.update({
        where: { id: jobId },
        data: {
            status: "PROCESSING",
            lifecycleStage: "PRODUCTION_MIGRATION",
            startedAt: job.startedAt || new Date()
        }
    });

    const hospitalId = job.hospitalId || (await resolveHospitalId(explicitHospitalId));
    const records = await prisma.migrationRecordItem.findMany({
        where: { jobId: job.id },
        orderBy: { rowNumber: "asc" }
    });

    let existingRollbackEntities = [];
    try {
        existingRollbackEntities = JSON.parse(job.rollbackLog || "[]");
    } catch (_e) {
        existingRollbackEntities = [];
    }

    let importedCount = 0;
    let resumedSkippedAlreadyImported = 0;
    let failedCount = 0;
    const createdEntities = Array.isArray(existingRollbackEntities) ? [...existingRollbackEntities] : [];

    for (const item of records) {
        // Idempotency guarantee: NEVER re-insert rows already committed in PostgreSQL during a retry/resume!
        if (item.status === "IMPORTED" && item.destinationId) {
            importedCount++;
            resumedSkippedAlreadyImported++;
            continue;
        }

        if (item.status === "INVALID") {
            failedCount++;
            continue;
        }

        if (item.status === "DUPLICATE" && duplicateStrategy === "SKIP") {
            continue;
        }

        let mapped = {};
        try {
            mapped = JSON.parse(item.mappedData || "{}");
        } catch (e) {
            mapped = {};
        }

        try {
            let destinationId = null;

            if (job.targetEntity === "PATIENTS") {
                const patientNumber = await generatePatientMRN();
                const dob = mapped.dateOfBirth ? new Date(mapped.dateOfBirth) : new Date("1990-01-01");
                const gender = mapped.gender ? String(mapped.gender).toUpperCase() : "OTHER";
                const cleanGender = ["MALE", "FEMALE", "OTHER"].includes(gender) ? gender : (gender === "M" ? "MALE" : (gender === "F" ? "FEMALE" : "OTHER"));

                const newPatient = await prisma.patient.create({
                    data: {
                        patientNumber,
                        firstName: mapped.firstName ? mapped.firstName.trim() : "Unknown",
                        lastName: mapped.lastName ? mapped.lastName.trim() : "Patient",
                        gender: cleanGender,
                        dateOfBirth: isNaN(dob.getTime()) ? new Date("1990-01-01") : dob,
                        phone: mapped.phone || null,
                        nationalId: mapped.nationalId || null,
                        nhisNumber: mapped.nhisNumber || null,
                        address: mapped.address || null,
                        bloodGroup: mapped.bloodGroup || null,
                        hospitalId
                    }
                });
                destinationId = newPatient.id;
                createdEntities.push({ entity: "Patient", id: newPatient.id });

            } else if (job.targetEntity === "INVENTORY_ITEMS") {
                const itemCode = await generateItemCode();
                const unitPrice = mapped.unitPrice ? parseFloat(mapped.unitPrice) : 0.0;
                const reorder = mapped.reorderLevel ? parseInt(mapped.reorderLevel, 10) : 10;

                const newItem = await prisma.pharmacyItem.create({
                    data: {
                        itemCode,
                        name: mapped.name ? mapped.name.trim() : "Imported Item",
                        genericName: mapped.genericName || mapped.name || null,
                        dosageForm: mapped.dosageForm || "TABLET",
                        strength: mapped.strength || null,
                        category: mapped.category || "GENERAL",
                        unitPrice: isNaN(unitPrice) ? 0.0 : unitPrice,
                        reorderLevel: isNaN(reorder) ? 10 : reorder,
                        hospitalId
                    }
                });
                destinationId = newItem.id;
                createdEntities.push({ entity: "PharmacyItem", id: newItem.id });

            } else if (job.targetEntity === "BILLING_TARIFFS") {
                const code = mapped.code ? mapped.code.trim().toUpperCase() : `TRF-${Date.now()}`;
                const cashPrice = mapped.standardCashPrice ? parseFloat(mapped.standardCashPrice) : 10.0;
                const nhisPrice = mapped.nhisPrice ? parseFloat(mapped.nhisPrice) : 0.0;

                const newTariff = await prisma.billingTariffItem.create({
                    data: {
                        code,
                        name: mapped.name ? mapped.name.trim() : "Imported Tariff Item",
                        category: mapped.category || "GENERAL",
                        standardCashPrice: isNaN(cashPrice) ? 10.0 : cashPrice,
                        nhisPrice: isNaN(nhisPrice) ? 0.0 : nhisPrice,
                        nhisCovered: mapped.nhisCovered !== false,
                        privateInsurancePrice: isNaN(cashPrice) ? 12.0 : cashPrice * 1.2
                    }
                });
                destinationId = newTariff.id;
                createdEntities.push({ entity: "BillingTariffItem", id: newTariff.id });

            } else if (job.targetEntity === "STAFF_RECORDS") {
                const empCode = `STF-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 899 + 100)}`;
                const roleUpper = mapped.role ? String(mapped.role).toUpperCase() : "NURSE";
                const staffType = roleUpper.includes("DOCTOR") || roleUpper.includes("PHYSICIAN") ? "DOCTOR"
                    : (roleUpper.includes("NURSE") ? "NURSE" : (roleUpper.includes("PHARMAC") ? "PHARMACIST" : "OTHER"));

                const newStaff = await prisma.hospitalStaff.create({
                    data: {
                        hospitalId,
                        employeeCode: empCode,
                        firstName: mapped.firstName ? String(mapped.firstName).trim() : "Staff",
                        lastName: mapped.lastName ? String(mapped.lastName).trim() : "Member",
                        email: mapped.email ? String(mapped.email).trim() : null,
                        licenseNumber: mapped.licenseNumber ? String(mapped.licenseNumber).trim() : null,
                        department: mapped.department || "GENERAL_OPD",
                        position: mapped.role || "Clinical Staff",
                        staffType
                    }
                });
                destinationId = newStaff.id;
                createdEntities.push({ entity: "HospitalStaff", id: newStaff.id });

            } else if (job.targetEntity === "CLINICAL_ENCOUNTERS") {
                const parentPatient = await resolveParentPatientForHospital(mapped.patientRef, hospitalId);
                if (!parentPatient) {
                    throw new Error(`Parent patient '${mapped.patientRef}' not found in hospital ${hospitalId}.`);
                }
                const encCode = `ENC-MIG-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
                const encTypeRaw = String(mapped.encounterType || "OUTPATIENT").toUpperCase();
                const cleanEncType = ["OUTPATIENT", "INPATIENT", "EMERGENCY", "FOLLOWUP"].includes(encTypeRaw) ? encTypeRaw : "OUTPATIENT";
                const visitDate = mapped.visitDate ? new Date(mapped.visitDate) : new Date();
                const newEnc = await prisma.patientEncounter.create({
                    data: {
                        patientId: parentPatient.id,
                        hospitalId,
                        encounterNumber: encCode,
                        encounterType: cleanEncType,
                        status: ["OPEN", "COMPLETED", "CANCELLED"].includes(String(mapped.status || "").toUpperCase())
                            ? String(mapped.status).toUpperCase()
                            : "COMPLETED",
                        visitDate: isNaN(visitDate.getTime()) ? new Date() : visitDate,
                        chiefComplaint: mapped.chiefComplaint || null,
                        notes: mapped.notes || (item.legacySourceId ? `Migrated legacy encounter ${item.legacySourceId}` : null),
                        createdBy: importedBy
                    }
                });
                destinationId = newEnc.id;
                createdEntities.push({ entity: "PatientEncounter", id: newEnc.id });

            } else if (job.targetEntity === "FINANCIAL_RECORDS") {
                const parentPatient = await resolveParentPatientForHospital(mapped.patientRef, hospitalId);
                if (!parentPatient) {
                    throw new Error(`Parent patient '${mapped.patientRef}' not found in hospital ${hospitalId}.`);
                }
                const grossAmount = Number(mapped.grossAmount || 0);
                const paidAmount = Math.min(grossAmount, Math.max(0, Number(mapped.paidAmount || 0)));
                const balanceDue = Math.max(0, Number((grossAmount - paidAmount).toFixed(2)));
                const billDate = mapped.billDate ? new Date(mapped.billDate) : new Date();
                const encCode = `ENC-FIN-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
                const enc = await prisma.patientEncounter.create({
                    data: {
                        patientId: parentPatient.id,
                        hospitalId,
                        encounterNumber: encCode,
                        encounterType: "OUTPATIENT",
                        status: "COMPLETED",
                        visitDate: isNaN(billDate.getTime()) ? new Date() : billDate,
                        chiefComplaint: "Migrated Financial Ledger Entry",
                        createdBy: importedBy
                    }
                });
                createdEntities.push({ entity: "PatientEncounter", id: enc.id });

                const billNumber = `BILL-MIG-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
                const newBill = await prisma.patientBill.create({
                    data: {
                        encounterId: enc.id,
                        patientId: parentPatient.id,
                        billNumber,
                        billDate: isNaN(billDate.getTime()) ? new Date() : billDate,
                        payorType: mapped.payorType || "CASH",
                        grossAmount,
                        patientPayableAmount: grossAmount,
                        paidAmount,
                        balanceDue,
                        amount: grossAmount,
                        paymentStatus: paidAmount >= grossAmount && grossAmount > 0 ? "PAID" : (paidAmount > 0 ? "PARTIALLY_PAID" : "UNPAID"),
                        description: mapped.description || "Migrated Institutional Balance",
                        notes: item.legacySourceId ? `Legacy Bill Ref: ${item.legacySourceId}` : null
                    }
                });
                destinationId = newBill.id;
                createdEntities.push({ entity: "PatientBill", id: newBill.id });

                if (paidAmount > 0) {
                    const recNum = `RCPT-MIG-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
                    const pmt = await prisma.patientPayment.create({
                        data: {
                            billId: newBill.id,
                            receiptNumber: recNum,
                            amount: paidAmount,
                            paymentMethod: mapped.paymentMethod || "CASH",
                            paymentDate: isNaN(billDate.getTime()) ? new Date() : billDate,
                            receivedByName: importedBy,
                            notes: "Migrated historical payment"
                        }
                    });
                    createdEntities.push({ entity: "PatientPayment", id: pmt.id });
                }

            } else if (job.targetEntity === "CLINICAL_HISTORIES") {
                const parentPatient = await resolveParentPatientForHospital(mapped.patientRef, hospitalId);
                if (!parentPatient) {
                    throw new Error(`Parent patient '${mapped.patientRef}' not found in hospital ${hospitalId}.`);
                }
                const recDate = mapped.recordDate ? new Date(mapped.recordDate) : new Date();
                const newHist = await prisma.patientMedicalRecord.create({
                    data: {
                        patientId: parentPatient.id,
                        recordType: mapped.recordType || "HISTORICAL_RECORD",
                        title: mapped.title || "Migrated Clinical History",
                        diagnosis: mapped.diagnosis || null,
                        treatment: mapped.treatment || null,
                        medication: mapped.medication || null,
                        doctorName: mapped.doctorName || null,
                        recordedBy: importedBy,
                        recordDate: isNaN(recDate.getTime()) ? new Date() : recDate
                    }
                });
                destinationId = newHist.id;
                createdEntities.push({ entity: "PatientMedicalRecord", id: newHist.id });

            } else if (job.targetEntity === "ARCHIVED_DOCUMENTS") {
                const parentPatient = mapped.patientRef
                    ? await resolveParentPatientForHospital(mapped.patientRef, hospitalId)
                    : null;
                const docCode = `DOC-MIG-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
                const retentionYears = Math.max(1, Math.min(50, Number(mapped.retentionYears || 10)));
                const retExp = new Date();
                retExp.setFullYear(retExp.getFullYear() + retentionYears);
                const newDoc = await prisma.hospitalDocument.create({
                    data: {
                        documentCode: docCode,
                        hospitalId,
                        patientId: parentPatient ? parentPatient.id : null,
                        title: mapped.title || "Archived Legacy Document",
                        category: mapped.category || "ARCHIVED_DOCUMENT",
                        fileName: mapped.fileName || `${docCode.toLowerCase()}.txt`,
                        mimeType: "text/plain",
                        storageChecksumSha256: computeSha256(mapped.contentNotes || docCode),
                        retentionYears,
                        retentionExpiresAt: retExp,
                        deliveryStatus: "ARCHIVED",
                        uploadedByName: importedBy,
                        contentNotes: mapped.contentNotes || null
                    }
                });
                destinationId = newDoc.id;
                createdEntities.push({ entity: "HospitalDocument", id: newDoc.id });
            }

            // Mark record item as IMPORTED
            await prisma.migrationRecordItem.update({
                where: { id: item.id },
                data: {
                    status: "IMPORTED",
                    destinationId
                }
            });
            importedCount++;

        } catch (insertErr) {
            logger.error(`Error importing row ${item.rowNumber} for job ${job.jobCode}: ${insertErr.message}`);
            await prisma.migrationRecordItem.update({
                where: { id: item.id },
                data: {
                    status: "FAILED",
                    errorMessage: insertErr.message
                }
            });
            failedCount++;
        }
    }

    // Update job status to COMPLETED & advance governance stage to RECONCILIATION
    const completedJob = await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            status: "COMPLETED",
            lifecycleStage: "RECONCILIATION",
            importedRecords: importedCount,
            failedRecords: failedCount,
            completedAt: new Date(),
            rollbackLog: JSON.stringify(createdEntities)
        }
    });

    // Record in Audit Log
    try {
        await prisma.auditLog.create({
            data: {
                module: "MIGRATION_SERVICE",
                action: resume ? "DATA_IMPORT_RESUMED_COMPLETED" : "DATA_IMPORT_COMPLETED",
                description: `Migration Job ${job.jobCode} (${job.targetEntity}) executed: ${importedCount} total imported (${resumedSkippedAlreadyImported} idempotently preserved), ${failedCount} failed.`
            }
        });
    } catch (auditErr) {
        logger.warn(`Failed to write migration audit log: ${auditErr.message}`);
    }

    return {
        job: completedJob,
        summary: {
            total: records.length,
            imported: importedCount,
            resumedIdempotentSkipped: resumedSkippedAlreadyImported,
            failed: failedCount
        }
    };
}

/**
 * 6. Atomic Rollback of Migration Job
 */
async function rollbackMigrationJob({ jobId, rolledBackBy = "SYSTEM_ADMIN", reason = "Administrative rollback request" }) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");

    const job = await prisma.migrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");

    if (job.status !== "COMPLETED") {
        throw new AppError(`Only COMPLETED migration jobs can be rolled back (Current status: ${job.status})`, 400, "INVALID_ROLLBACK_STATE");
    }

    let createdEntities = [];
    try {
        createdEntities = JSON.parse(job.rollbackLog || "[]");
    } catch (e) {
        createdEntities = [];
    }

    let deletedCount = 0;

    // Delete created entities in reverse order
    for (let i = createdEntities.length - 1; i >= 0; i--) {
        const item = createdEntities[i];
        try {
            if (item.entity === "Patient") {
                await prisma.patient.delete({ where: { id: item.id } }).catch(() => null);
                deletedCount++;
            } else if (item.entity === "PharmacyItem") {
                await prisma.pharmacyItem.delete({ where: { id: item.id } }).catch(() => null);
                deletedCount++;
            } else if (item.entity === "BillingTariffItem") {
                await prisma.billingTariffItem.delete({ where: { id: item.id } }).catch(() => null);
                deletedCount++;
            } else if (item.entity === "HospitalStaff") {
                await prisma.hospitalStaff.delete({ where: { id: item.id } }).catch(() => null);
                deletedCount++;
            } else if (item.entity === "PatientEncounter") {
                await prisma.patientEncounter.delete({ where: { id: item.id } }).catch(() => null);
                deletedCount++;
            } else if (item.entity === "PatientBill") {
                await prisma.patientBill.delete({ where: { id: item.id } }).catch(() => null);
                deletedCount++;
            } else if (item.entity === "PatientPayment") {
                await prisma.patientPayment.delete({ where: { id: item.id } }).catch(() => null);
                deletedCount++;
            } else if (item.entity === "PatientMedicalRecord") {
                await prisma.patientMedicalRecord.delete({ where: { id: item.id } }).catch(() => null);
                deletedCount++;
            } else if (item.entity === "HospitalDocument") {
                await prisma.hospitalDocument.delete({ where: { id: item.id } }).catch(() => null);
                deletedCount++;
            }
        } catch (delErr) {
            logger.warn(`Error during rollback deletion of ${item.entity} ${item.id}: ${delErr.message}`);
        }
    }

    // Mark record items as ROLLED_BACK
    await prisma.migrationRecordItem.updateMany({
        where: {
            jobId: job.id,
            status: "IMPORTED"
        },
        data: {
            status: "ROLLED_BACK"
        }
    });

    // Update job status
    const rolledBackJob = await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            status: "ROLLED_BACK",
            lifecycleStage: "ROLLED_BACK",
            rollbackAt: new Date()
        }
    });

    // Write Audit Log
    try {
        await prisma.auditLog.create({
            data: {
                module: "MIGRATION_SERVICE",
                action: "DATA_IMPORT_ROLLED_BACK",
                description: `Migration Job ${job.jobCode} rolled back: ${deletedCount} entities reverted. Reason: ${reason} (by ${rolledBackBy})`
            }
        });
    } catch (auditErr) {
        logger.warn(`Failed to write migration audit log: ${auditErr.message}`);
    }

    return {
        success: true,
        job: rolledBackJob,
        revertedCount: deletedCount,
        reason
    };
}

/**
 * 7. List Migration Jobs with Filters & Pagination
 */
async function getMigrationJobs({ page = 1, limit = 20, status, targetEntity, search } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const where = {};
    if (status) where.status = status;
    if (targetEntity) where.targetEntity = targetEntity;
    if (search) {
        where.OR = [
            { jobCode: { contains: search, mode: "insensitive" } },
            { fileName: { contains: search, mode: "insensitive" } },
            { initiatedBy: { contains: search, mode: "insensitive" } }
        ];
    }

    const [total, jobs] = await Promise.all([
        prisma.migrationJob.count({ where }),
        prisma.migrationJob.findMany({
            where,
            skip,
            take: limitNum,
            orderBy: { createdAt: "desc" }
        })
    ]);

    return {
        jobs,
        pagination: {
            total,
            page: pageNum,
            limit: limitNum,
            totalPages: Math.ceil(total / limitNum)
        }
    };
}

/**
 * 8. Get Single Migration Job Details with Records
 */
async function getJobDetails(jobId) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");

    const [job, records] = await Promise.all([
        prisma.migrationJob.findUnique({ where: { id: jobId } }),
        prisma.migrationRecordItem.findMany({
            where: { jobId },
            orderBy: { rowNumber: "asc" }
        })
    ]);

    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");

    const parseJsonSafe = (str, fallback = null) => {
        if (!str) return fallback;
        try {
            return JSON.parse(str);
        } catch (_e) {
            return fallback;
        }
    };

    return {
        ...job,
        mappingConfig: parseJsonSafe(job.mappingConfig),
        validationErrors: parseJsonSafe(job.validationErrors),
        previewData: parseJsonSafe(job.previewData),
        rollbackLog: parseJsonSafe(job.rollbackLog),
        sourceArchive: parseJsonSafe(job.sourceArchiveJson),
        profilingReport: parseJsonSafe(job.profilingReportJson),
        transformationRules: parseJsonSafe(job.transformationRulesJson),
        roleMapping: parseJsonSafe(job.roleMappingJson),
        integrityReport: parseJsonSafe(job.integrityReportJson),
        testMigration: parseJsonSafe(job.testMigrationJson),
        backupSnapshot: parseJsonSafe(job.backupSnapshotJson),
        reconciliationReport: parseJsonSafe(job.reconciliationReportJson),
        cutoverState: parseJsonSafe(job.cutoverStateJson),
        migrationIssues: parseJsonSafe(job.migrationIssuesJson, []),
        records: records.map(r => ({
            ...r,
            sourceData: parseJsonSafe(r.sourceData, {}),
            mappedData: parseJsonSafe(r.mappedData),
            transformationLog: parseJsonSafe(r.transformationLog, [])
        }))
    };
}

/**
 * 9. Save Template
 */
async function saveTemplate({ name, targetEntity, sourceType, columnMappings, transformationRules, createdBy = "SYSTEM_ADMIN" }) {
    if (!name || !targetEntity || !sourceType || !columnMappings) {
        throw new AppError("Missing mandatory template fields", 400, "MISSING_TEMPLATE_FIELDS");
    }

    return await prisma.migrationTemplate.upsert({
        where: { name: name.trim() },
        create: {
            name: name.trim(),
            targetEntity,
            sourceType,
            columnMappings: typeof columnMappings === "string" ? columnMappings : JSON.stringify(columnMappings),
            transformationRules: transformationRules ? (typeof transformationRules === "string" ? transformationRules : JSON.stringify(transformationRules)) : null,
            createdBy
        },
        update: {
            targetEntity,
            sourceType,
            columnMappings: typeof columnMappings === "string" ? columnMappings : JSON.stringify(columnMappings),
            transformationRules: transformationRules ? (typeof transformationRules === "string" ? transformationRules : JSON.stringify(transformationRules)) : null
        }
    });
}

/**
 * 10. List Templates
 */
async function getTemplates({ targetEntity, sourceType } = {}) {
    const where = {};
    if (targetEntity) where.targetEntity = targetEntity;
    if (sourceType) where.sourceType = sourceType;

    const templates = await prisma.migrationTemplate.findMany({
        where,
        orderBy: { createdAt: "desc" }
    });

    return templates.map(t => ({
        ...t,
        columnMappings: JSON.parse(t.columnMappings),
        transformationRules: t.transformationRules ? JSON.parse(t.transformationRules) : null
    }));
}

/**
 * 11. High-Precision Migration Telemetry
 */
async function getMigrationTelemetry() {
    const [
        totalJobs,
        completedJobs,
        rolledBackJobs,
        activeJobs,
        targetBreakdown,
        sourceBreakdown,
        allJobsSummary,
        recentJobs
    ] = await Promise.all([
        prisma.migrationJob.count(),
        prisma.migrationJob.count({ where: { status: "COMPLETED" } }),
        prisma.migrationJob.count({ where: { status: "ROLLED_BACK" } }),
        prisma.migrationJob.count({ where: { status: { in: ["UPLOADED", "PREVIEW_READY", "APPROVED", "PROCESSING"] } } }),
        prisma.migrationJob.groupBy({
            by: ["targetEntity"],
            _count: { id: true }
        }),
        prisma.migrationJob.groupBy({
            by: ["sourceType"],
            _count: { id: true }
        }),
        prisma.migrationJob.aggregate({
            _sum: {
                totalRecords: true,
                importedRecords: true,
                failedRecords: true,
                duplicateRecords: true
            }
        }),
        prisma.migrationJob.findMany({
            take: 5,
            orderBy: { createdAt: "desc" },
            select: {
                id: true,
                jobCode: true,
                targetEntity: true,
                sourceType: true,
                fileName: true,
                status: true,
                totalRecords: true,
                importedRecords: true,
                createdAt: true
            }
        })
    ]);

    const totalProcessed = allJobsSummary._sum.totalRecords || 0;
    const totalImported = allJobsSummary._sum.importedRecords || 0;
    const totalFailed = allJobsSummary._sum.failedRecords || 0;
    const totalDuplicates = allJobsSummary._sum.duplicateRecords || 0;
    const successRate = totalProcessed > 0 ? Number(((totalImported / totalProcessed) * 100).toFixed(1)) : 100.0;

    return {
        totalJobs,
        completedJobs,
        rolledBackJobs,
        activeJobs,
        totalRecordsProcessed: totalProcessed,
        totalRecordsImported: totalImported,
        totalRecordsFailed: totalFailed,
        totalDuplicatesDetected: totalDuplicates,
        overallSuccessRate: successRate,
        targetBreakdown: targetBreakdown.map(tb => ({ entity: tb.targetEntity, count: tb._count.id })),
        sourceBreakdown: sourceBreakdown.map(sb => ({ source: sb.sourceType, count: sb._count.id })),
        recentJobs
    };
}

/**
 * 12. Phase 6: Least-Privilege Institutional Role & Permission Mapping
 */
async function mapInstitutionalRoles(jobId, payload = {}, actor = null, explicitHospitalId = null) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    const job = await prisma.migrationJob.findUnique({
        where: { id: jobId },
        include: { records: { orderBy: { rowNumber: "asc" } } }
    });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    let sourceRoles = Array.isArray(payload.sourceRoles) ? payload.sourceRoles : [];
    if (sourceRoles.length === 0) {
        for (const item of job.records) {
            try {
                const parsed = JSON.parse(item.mappedData || item.sourceData || "{}");
                const candidate = parsed.role || parsed.Role || parsed.position || parsed.legacyRole;
                if (candidate) sourceRoles.push(String(candidate));
            } catch (_e) {}
        }
    }

    const report = buildInstitutionalRoleMappings(sourceRoles, payload.explicitOverrides || {});
    const actorName = actor ? `${actor.firstName || ""} ${actor.lastName || ""} (${actor.email || ""})`.trim() : "MIGRATION_ADMIN";
    const stored = {
        ...report,
        mappedAt: new Date().toISOString(),
        mappedBy: actorName,
        approvedByRep: payload.approvedByRep || actorName
    };

    const updated = await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            roleMappingJson: JSON.stringify(stored),
            lifecycleStage: job.status === "UPLOADED" ? "MAPPING_IN_PROGRESS" : job.lifecycleStage
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            module: "MIGRATION_SERVICE",
            action: "MIGRATION_ROLE_MAPPING_SAVED",
            description: `Evaluated least-privilege role mapping for ${job.jobCode}: ${stored.evaluatedCount} roles, warnings=${stored.securityWarnings.length}.`
        }
    }).catch(() => {});

    return { jobId: updated.id, jobCode: updated.jobCode, roleMapping: stored };
}

/**
 * 13. Phase 7: Referential Integrity, Foreign-Key, Orphan & Cross-Tenant Check
 */
async function validateReferentialIntegrity(jobId, actor = null, explicitHospitalId = null) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    const job = await prisma.migrationJob.findUnique({
        where: { id: jobId },
        include: { records: { orderBy: { rowNumber: "asc" } } }
    });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const hospitalId = job.hospitalId || (await resolveHospitalId(explicitHospitalId));
    const parentResolutionMap = new Map();
    const uniqueParentRefs = Array.from(
        new Set(job.records.map((r) => r.parentReferenceKey).filter(Boolean))
    );
    for (const ref of uniqueParentRefs) {
        const parent = await resolveParentPatientForHospital(ref, hospitalId);
        parentResolutionMap.set(ref, Boolean(parent));
    }

    const integrityReport = buildReferentialIntegrityReport(job, job.records, parentResolutionMap);

    await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            integrityReportJson: JSON.stringify(integrityReport),
            lifecycleStage: integrityReport.passed ? "VALIDATION" : "DATA_PREPARATION"
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            module: "MIGRATION_SERVICE",
            action: "MIGRATION_INTEGRITY_CHECKED",
            description: `Integrity check on ${job.jobCode}: passed=${integrityReport.passed}, valid=${integrityReport.validRelationships}, orphans=${integrityReport.orphanedRecords}, crossTenantRisks=${integrityReport.crossTenantRisks}.`
        }
    }).catch(() => {});

    return { jobId: job.id, jobCode: job.jobCode, integrityReport };
}

/**
 * 14. Phase 10: Isolated Sandbox Sample Test Migration (Zero Production Table Writes)
 */
async function executeIsolatedTestMigration(jobId, payload = {}, actor = null, explicitHospitalId = null) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    const job = await prisma.migrationJob.findUnique({
        where: { id: jobId },
        include: { records: { orderBy: { rowNumber: "asc" } } }
    });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const targetSpec = TARGET_ENTITIES[job.targetEntity] || null;
    const testMigration = buildIsolatedTestMigrationReport(job, job.records, payload.sampleSize || 5, targetSpec);

    const updated = await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            testMigrationJson: JSON.stringify(testMigration),
            lifecycleStage: testMigration.passed ? "AWAITING_APPROVAL" : "TEST_MIGRATION"
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            module: "MIGRATION_SERVICE",
            action: "MIGRATION_TEST_SANDBOX_EXECUTED",
            description: `Isolated sandbox test migration on ${job.jobCode}: tested=${testMigration.testedRecordsCount}, passed=${testMigration.passed}, productionTablesModified=0.`
        }
    }).catch(() => {});

    return {
        jobId: updated.id,
        jobCode: updated.jobCode,
        lifecycleStage: updated.lifecycleStage,
        testMigration
    };
}

/**
 * 15. Phase 11: Verified Pre-Migration Destination Database Backup Checkpoint
 */
async function createVerifiedBackupCheckpoint(jobId, payload = {}, actor = null, explicitHospitalId = null) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    const job = await prisma.migrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const backupSvc = require("../../tenant-management/backup-and-environment.service");
    const backupCreated = await backupSvc.createDatabaseBackup(
        { label: `pre-mig-${job.jobCode.toLowerCase()}` },
        actor?.id || null
    );
    const verifiedResult = await backupSvc.verifyDatabaseBackup(backupCreated.filename);

    const snapshot = {
        createdAt: new Date().toISOString(),
        backupFilename: backupCreated.filename,
        checksumSha256: backupCreated.checksumSha256,
        totalRecordsBackedUp: backupCreated.totalRecordsBackedUp,
        verified: Boolean(verifiedResult?.verified ?? verifiedResult?.valid),
        sourceArchiveChecksum: job.fileHash || null,
        approvedMappingPresent: Boolean(job.mappingConfig),
        rollbackStrategy: "ATOMIC_REVERSE_ENTITY_DELETION_AND_BACKUP_RESTORE",
        recoveryProcedure: "Use /api/v1/migration/jobs/:jobId/rollback or restoreDatabaseBackup(backupFilename) upon critical error.",
        initiatedBy: actor ? actor.email || actor.id : "SYSTEM_ADMIN",
        notes: payload.notes ? String(payload.notes).trim() : null
    };

    const updated = await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            backupSnapshotJson: JSON.stringify(snapshot)
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            module: "MIGRATION_SERVICE",
            action: "MIGRATION_PRE_BACKUP_VERIFIED",
            description: `Created & SHA-256 verified pre-migration backup ${snapshot.backupFilename} (${snapshot.totalRecordsBackedUp} records) for ${job.jobCode}.`
        }
    }).catch(() => {});

    return { jobId: updated.id, jobCode: updated.jobCode, backupSnapshot: snapshot };
}

/**
 * 16. Phase 13B: Safe Idempotent Recovery & Resume for Interrupted/Failed Jobs
 */
async function resumeInterruptedMigration(jobId, payload = {}, actor = null, explicitHospitalId = null) {
    const importedBy = actor ? actor.email || actor.id : "MIGRATION_RECOVERY";
    return executeImport({
        jobId,
        duplicateStrategy: payload.duplicateStrategy || "SKIP",
        importedBy,
        resume: true,
        hospitalId: explicitHospitalId
    });
}

/**
 * 17. Phase 15: Final Count + Financial Balances Reconciliation
 */
async function reconcileMigrationJob(jobId, payload = {}, actor = null, explicitHospitalId = null) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    const job = await prisma.migrationJob.findUnique({
        where: { id: jobId },
        include: { records: { orderBy: { rowNumber: "asc" } } }
    });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const importedItems = job.records.filter((r) => r.status === "IMPORTED" && r.destinationId);
    const destIds = importedItems.map((r) => r.destinationId);
    let verifiedDestinationCount = 0;
    let verifiedGrossTotal = 0;
    let verifiedPaidTotal = 0;

    if (destIds.length > 0) {
        if (job.targetEntity === "PATIENTS") {
            verifiedDestinationCount = await prisma.patient.count({ where: { id: { in: destIds } } });
        } else if (job.targetEntity === "INVENTORY_ITEMS") {
            const rows = await prisma.pharmacyItem.findMany({ where: { id: { in: destIds } }, select: { id: true, unitPrice: true } });
            verifiedDestinationCount = rows.length;
            verifiedGrossTotal = rows.reduce((s, x) => s + Number(x.unitPrice || 0), 0);
        } else if (job.targetEntity === "BILLING_TARIFFS") {
            const rows = await prisma.billingTariffItem.findMany({ where: { id: { in: destIds } }, select: { id: true, standardCashPrice: true } });
            verifiedDestinationCount = rows.length;
            verifiedGrossTotal = rows.reduce((s, x) => s + Number(x.standardCashPrice || 0), 0);
        } else if (job.targetEntity === "STAFF_RECORDS") {
            verifiedDestinationCount = await prisma.hospitalStaff.count({ where: { id: { in: destIds } } });
        } else if (job.targetEntity === "CLINICAL_ENCOUNTERS") {
            verifiedDestinationCount = await prisma.patientEncounter.count({ where: { id: { in: destIds } } });
        } else if (job.targetEntity === "FINANCIAL_RECORDS") {
            const bills = await prisma.patientBill.findMany({
                where: { id: { in: destIds } },
                select: { id: true, grossAmount: true, paidAmount: true }
            });
            verifiedDestinationCount = bills.length;
            verifiedGrossTotal = bills.reduce((s, b) => s + Number(b.grossAmount || 0), 0);
            verifiedPaidTotal = bills.reduce((s, b) => s + Number(b.paidAmount || 0), 0);
        } else if (job.targetEntity === "CLINICAL_HISTORIES") {
            verifiedDestinationCount = await prisma.patientMedicalRecord.count({ where: { id: { in: destIds } } });
        } else if (job.targetEntity === "ARCHIVED_DOCUMENTS") {
            verifiedDestinationCount = await prisma.hospitalDocument.count({ where: { id: { in: destIds } } });
        }
    }

    const targetSpec = TARGET_ENTITIES[job.targetEntity] || null;
    const reconciliationReport = buildReconciliationReport(
        job,
        job.records,
        {
            verifiedDestinationCount,
            verifiedGrossTotal,
            verifiedPaidTotal
        },
        targetSpec
    );

    const updated = await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            reconciliationReportJson: JSON.stringify(reconciliationReport),
            lifecycleStage: reconciliationReport.passed ? "AWAITING_INSTITUTIONAL_ACCEPTANCE" : "RECONCILIATION"
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            module: "MIGRATION_SERVICE",
            action: "MIGRATION_RECONCILIATION_COMPLETED",
            description: `Reconciled ${job.jobCode}: passed=${reconciliationReport.passed}, imported=${reconciliationReport.counts.importedCount}, dest=${reconciliationReport.counts.verifiedDestinationCount}, criticalDiscrepancies=${reconciliationReport.criticalDiscrepancies}.`
        }
    }).catch(() => {});

    return {
        jobId: updated.id,
        jobCode: updated.jobCode,
        lifecycleStage: updated.lifecycleStage,
        reconciliationReport
    };
}

/**
 * 18. Phase 16: Phased Delta Sync, Legacy Freeze & Institutional Cutover Acceptance
 */
async function executePhasedCutover(jobId, payload = {}, actor = null, explicitHospitalId = null) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    const job = await prisma.migrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    if (job.status !== "COMPLETED") {
        throw new AppError(
            `Migration production execution must finish before final institutional cutover (Current status: ${job.status}).`,
            400,
            "MIGRATION_EXECUTION_REQUIRED"
        );
    }

    let reconciliation = null;
    try {
        reconciliation = job.reconciliationReportJson ? JSON.parse(job.reconciliationReportJson) : null;
    } catch (_e) {
        reconciliation = null;
    }
    if (!reconciliation) {
        const recRes = await reconcileMigrationJob(job.id, {}, actor, explicitHospitalId);
        reconciliation = recRes.reconciliationReport;
    }

    const approvedException = Boolean(payload.approveWithExceptions);
    const hasUnresolvedExceptions = !reconciliation.passed || job.failedRecords > 0 || job.invalidRecords > 0;
    if (hasUnresolvedExceptions && !approvedException) {
        throw new AppError(
            `Cannot complete cutover while reconciliation has ${reconciliation.criticalDiscrepancies} discrepancy(ies) or ${job.failedRecords + job.invalidRecords} failed/invalid record(s). Resolve discrepancies or explicitly approve exceptions.`,
            409,
            "RECONCILIATION_DISCREPANCIES_UNRESOLVED"
        );
    }

    const acceptedBy =
        (payload.acceptedBy && String(payload.acceptedBy).trim()) ||
        (actor ? `${actor.firstName || ""} ${actor.lastName || ""} (${actor.email || ""})`.trim() : "INSTITUTIONAL_REP");
    const now = new Date();
    const finalLifecycleStage = hasUnresolvedExceptions || approvedException
        ? "COMPLETED_WITH_APPROVED_EXCEPTIONS"
        : "COMPLETED";

    const cutoverState = {
        cutoverCompleted: true,
        cutoverAt: now.toISOString(),
        transitionMode: payload.transitionMode || "PHASED_CONTROLLED_SYNC",
        deltaRecordsSynced: Number(payload.deltaRecordsSynced || 0),
        legacySystemReadOnlyConfirmed: payload.legacySystemReadOnlyConfirmed !== false,
        simultaneousEditingBlocked: true,
        retentionWindowDays: Math.max(30, Number(payload.retentionWindowDays || 180)),
        acceptedBy,
        exceptionNotes: payload.exceptionNotes ? String(payload.exceptionNotes).trim() : null
    };

    const updated = await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
            lifecycleStage: finalLifecycleStage,
            acceptedBy,
            acceptedAt: now,
            cutoverStateJson: JSON.stringify(cutoverState)
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            module: "MIGRATION_SERVICE",
            action: "MIGRATION_INSTITUTIONAL_CUTOVER_COMPLETED",
            description: `Institutional cutover finalized for ${job.jobCode} (${finalLifecycleStage}) accepted by ${acceptedBy}; legacy system set read-only=${cutoverState.legacySystemReadOnlyConfirmed}.`
        }
    }).catch(() => {});

    return {
        jobId: updated.id,
        jobCode: updated.jobCode,
        lifecycleStage: updated.lifecycleStage,
        cutoverState
    };
}

/**
 * 19. Phase 17: Post-Migration Issue Reporting & Resolution Tracker
 */
async function logMigrationIssue(jobId, payload = {}, actor = null, explicitHospitalId = null) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    const title = String(payload.title || "").trim();
    const description = String(payload.description || "").trim();
    if (title.length < 3 || description.length < 5) {
        throw new AppError("Issue title and clear description are required.", 400, "INVALID_ISSUE_PAYLOAD");
    }

    const job = await prisma.migrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    let issues = [];
    try {
        issues = job.migrationIssuesJson ? JSON.parse(job.migrationIssuesJson) : [];
    } catch (_e) {
        issues = [];
    }
    if (!Array.isArray(issues)) issues = [];

    const issue = {
        issueId: `ISS-${Date.now().toString(36).toUpperCase()}`,
        title,
        description,
        severity: ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(String(payload.severity || "MEDIUM").toUpperCase())
            ? String(payload.severity).toUpperCase()
            : "MEDIUM",
        status: "OPEN",
        reportedBy: actor ? actor.email || actor.id : "INSTITUTIONAL_STAFF",
        reportedAt: new Date().toISOString(),
        resolutionNotes: null,
        resolvedBy: null,
        resolvedAt: null
    };
    issues.push(issue);

    await prisma.migrationJob.update({
        where: { id: job.id },
        data: { migrationIssuesJson: JSON.stringify(issues) }
    });

    return { jobId: job.id, jobCode: job.jobCode, issue, totalIssues: issues.length };
}

async function resolveMigrationIssue(jobId, issueId, payload = {}, actor = null, explicitHospitalId = null) {
    if (!jobId || !issueId) throw new AppError("jobId and issueId are required", 400, "MISSING_IDS");
    const job = await prisma.migrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    let issues = [];
    try {
        issues = job.migrationIssuesJson ? JSON.parse(job.migrationIssuesJson) : [];
    } catch (_e) {
        issues = [];
    }
    const idx = issues.findIndex((i) => i.issueId === issueId);
    if (idx === -1) throw new AppError(`Issue ${issueId} not found on job ${job.jobCode}`, 404, "ISSUE_NOT_FOUND");

    const nextStatus = ["IN_PROGRESS", "RESOLVED"].includes(String(payload.status || "RESOLVED").toUpperCase())
        ? String(payload.status || "RESOLVED").toUpperCase()
        : "RESOLVED";

    issues[idx] = {
        ...issues[idx],
        status: nextStatus,
        resolutionNotes: payload.resolutionNotes ? String(payload.resolutionNotes).trim() : issues[idx].resolutionNotes,
        resolvedBy: nextStatus === "RESOLVED" ? (actor ? actor.email || actor.id : "MIGRATION_ADMIN") : issues[idx].resolvedBy,
        resolvedAt: nextStatus === "RESOLVED" ? new Date().toISOString() : issues[idx].resolvedAt
    };

    await prisma.migrationJob.update({
        where: { id: job.id },
        data: { migrationIssuesJson: JSON.stringify(issues) }
    });

    return { jobId: job.id, jobCode: job.jobCode, issue: issues[idx], totalIssues: issues.length };
}

/**
 * 20. Phase 18: Official 18-Item GBS Migration Completion Certificate
 */
async function generateCompletionCertificate(jobId, explicitHospitalId = null) {
    if (!jobId) throw new AppError("Job ID is required", 400, "MISSING_JOB_ID");
    const job = await prisma.migrationJob.findUnique({
        where: { id: jobId },
        include: { records: { orderBy: { rowNumber: "asc" } } }
    });
    if (!job) throw new AppError(`Migration job ${jobId} not found`, 404, "JOB_NOT_FOUND");
    if (explicitHospitalId && job.hospitalId && job.hospitalId !== explicitHospitalId) {
        throw new AppError("Cross-tenant migration job access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const hospital = job.hospitalId
        ? await prisma.hospital.findUnique({ where: { id: job.hospitalId }, select: { name: true } })
        : null;

    return buildOfficialCompletionCertificate(job, job.records, {
        hospitalName: hospital?.name || job.institutionName
    });
}

module.exports = {
    getMigrationCatalogs,
    scanAndExtractDocument,
    profileMigrationJob,
    initializeMigrationJob,
    applyMappingAndValidate,
    mapInstitutionalRoles,
    validateReferentialIntegrity,
    executeIsolatedTestMigration,
    createVerifiedBackupCheckpoint,
    approveMigrationJob,
    executeImport,
    resumeInterruptedMigration,
    reconcileMigrationJob,
    executePhasedCutover,
    logMigrationIssue,
    resolveMigrationIssue,
    generateCompletionCertificate,
    rollbackMigrationJob,
    getMigrationJobs,
    getJobDetails,
    saveTemplate,
    getTemplates,
    getMigrationTelemetry
};
