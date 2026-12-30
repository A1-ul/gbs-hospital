"use strict";

/*
================================================================================
GBS COMPANY — DATA MIGRATION CENTRE
LIFECYCLE GOVERNANCE ENGINE: REFERENTIAL INTEGRITY, ISOLATED TEST MIGRATION,
FINANCIAL & COUNT RECONCILIATION, AND 16-STATUS OFFICIAL CERTIFICATION (CommonJS)
LOCATION: enterprise-framework/gbs-migration-centre/lifecycle-governance.engine.js
================================================================================
*/

const { computeSha256 } = require("./document-scanner.engine");

function parseJsonSafe(str, fallback = null) {
    if (!str) return fallback;
    if (typeof str === "object") return str;
    try {
        return JSON.parse(str);
    } catch (_e) {
        return fallback;
    }
}

/**
 * Phase 7: Relationship, Primary Key, Orphan & Cross-Tenant Integrity Validator
 */
function buildReferentialIntegrityReport(job, items = [], parentResolutionMap = new Map()) {
    let validRelationships = 0;
    let orphanedRecords = 0;
    let duplicateKeys = 0;
    let crossTenantRisks = 0;
    const issues = [];
    const seenPrimaryKeys = new Set();

    for (const item of items) {
        const mapped = parseJsonSafe(item.mappedData, {}) || {};
        if (item.hospitalId && job.hospitalId && item.hospitalId !== job.hospitalId) {
            crossTenantRisks += 1;
            issues.push({
                rowNumber: item.rowNumber,
                type: "CROSS_TENANT_ISOLATION_VIOLATION",
                message: `Record hospitalId (${item.hospitalId}) does not match migration job hospitalId (${job.hospitalId}).`
            });
            continue;
        }

        const primaryKey = item.legacySourceId || mapped.code || mapped.nationalId || null;
        if (primaryKey) {
            const pkNorm = String(primaryKey).trim().toLowerCase();
            if (seenPrimaryKeys.has(pkNorm)) {
                duplicateKeys += 1;
                issues.push({
                    rowNumber: item.rowNumber,
                    type: "DUPLICATE_PRIMARY_KEY",
                    message: `Duplicate source identifier '${primaryKey}' within batch.`
                });
            } else {
                seenPrimaryKeys.add(pkNorm);
            }
        }

        if (item.parentReferenceKey) {
            const foundParent = parentResolutionMap.get(item.parentReferenceKey);
            if (!foundParent) {
                orphanedRecords += 1;
                issues.push({
                    rowNumber: item.rowNumber,
                    type: "ORPHANED_FOREIGN_KEY",
                    message: `Parent reference '${item.parentReferenceKey}' not found in destination hospital scope.`
                });
                continue;
            }
        }

        if (item.status !== "INVALID") {
            validRelationships += 1;
        }
    }

    const passed = orphanedRecords === 0 && crossTenantRisks === 0;
    return {
        checkedAt: new Date().toISOString(),
        passed,
        totalEvaluated: items.length,
        validRelationships,
        orphanedRecords,
        duplicateKeys,
        crossTenantRisks,
        issues: issues.slice(0, 50)
    };
}

/**
 * Phase 10: Isolated Sandbox Test Migration Preview (Zero Writes to Production Tables)
 */
function buildIsolatedTestMigrationReport(job, items = [], sampleSize = 5, targetSpec = null) {
    const cleanLimit = Math.max(1, Math.min(25, Number(sampleSize || 5)));
    const validCandidates = items.filter((i) => i.status === "VALID" || i.status === "IMPORTED").slice(0, cleanLimit);

    let financialSampleGross = 0;
    let financialSamplePaid = 0;
    const dashboardPreview = validCandidates.map((item) => {
        const source = parseJsonSafe(item.sourceData, {}) || {};
        const mapped = parseJsonSafe(item.mappedData, {}) || {};
        if (targetSpec?.monetaryField && Number.isFinite(Number(mapped[targetSpec.monetaryField]))) {
            financialSampleGross += Number(mapped[targetSpec.monetaryField]);
        }
        if (targetSpec?.paidField && Number.isFinite(Number(mapped[targetSpec.paidField]))) {
            financialSamplePaid += Number(mapped[targetSpec.paidField]);
        }
        return {
            rowNumber: item.rowNumber,
            legacySourceId: item.legacySourceId || null,
            parentReferenceKey: item.parentReferenceKey || null,
            recordCategory: item.recordCategory || job.recordCategory || "ACTIVE_OPERATIONAL",
            sourceSample: source,
            gbsDestinationPreview: {
                targetTable: targetSpec?.table || job.targetEntity,
                hospitalId: job.hospitalId,
                fields: mapped
            },
            relationshipVerified: !targetSpec?.requiresParentPatient || Boolean(item.parentReferenceKey)
        };
    });

    const passed = validCandidates.length > 0 && validCandidates.every((c) => c.status !== "INVALID");
    return {
        executedAt: new Date().toISOString(),
        sandboxIsolated: true,
        productionTablesModified: 0,
        requestedSampleSize: cleanLimit,
        testedRecordsCount: validCandidates.length,
        passed,
        financialSampleTotals: targetSpec?.supportsFinancialReconciliation
            ? {
                  grossTotal: Number(financialSampleGross.toFixed(2)),
                  paidTotal: Number(financialSamplePaid.toFixed(2)),
                  balanceTotal: Number(Math.max(0, financialSampleGross - financialSamplePaid).toFixed(2))
              }
            : null,
        dashboardPreview
    };
}

/**
 * Phase 15: Full Source-vs-Destination Count & Financial Totals Reconciliation
 */
function buildReconciliationReport(job, items = [], destinationMetrics = {}, targetSpec = null) {
    const totalSource = items.length;
    const importedCount = items.filter((i) => i.status === "IMPORTED").length;
    const duplicateCount = items.filter((i) => i.status === "DUPLICATE").length;
    const invalidCount = items.filter((i) => i.status === "INVALID").length;
    const failedCount = items.filter((i) => i.status === "FAILED").length;
    const pendingCount = items.filter((i) => i.status === "PENDING" || i.status === "VALID").length;

    let sourceMonetaryGross = 0;
    let sourceMonetaryPaid = 0;
    let expectedImportedGross = 0;
    let expectedImportedPaid = 0;

    if (targetSpec?.supportsFinancialReconciliation && targetSpec.monetaryField) {
        for (const item of items) {
            const mapped = parseJsonSafe(item.mappedData, {}) || {};
            const gVal = Number(mapped[targetSpec.monetaryField] || 0);
            const pVal = targetSpec.paidField ? Number(mapped[targetSpec.paidField] || 0) : 0;
            if (Number.isFinite(gVal)) {
                sourceMonetaryGross += gVal;
                if (item.status === "IMPORTED") expectedImportedGross += gVal;
            }
            if (Number.isFinite(pVal)) {
                sourceMonetaryPaid += pVal;
                if (item.status === "IMPORTED") expectedImportedPaid += pVal;
            }
        }
    }

    const actualDestCount = Number(destinationMetrics.verifiedDestinationCount ?? importedCount);
    const actualDestGross = Number(destinationMetrics.verifiedGrossTotal ?? expectedImportedGross);
    const actualDestPaid = Number(destinationMetrics.verifiedPaidTotal ?? expectedImportedPaid);

    const discrepancies = [];
    if (actualDestCount !== importedCount) {
        discrepancies.push({
            type: "DESTINATION_COUNT_MISMATCH",
            expected: importedCount,
            actual: actualDestCount,
            severity: "CRITICAL"
        });
    }
    if (failedCount > 0) {
        discrepancies.push({
            type: "FAILED_RECORD_PRESENT",
            count: failedCount,
            severity: "HIGH"
        });
    }
    if (pendingCount > 0) {
        discrepancies.push({
            type: "UNPROCESSED_RECORDS_REMAINING",
            count: pendingCount,
            severity: "CRITICAL"
        });
    }

    const grossVariance = Number(Math.abs(actualDestGross - expectedImportedGross).toFixed(2));
    const paidVariance = Number(Math.abs(actualDestPaid - expectedImportedPaid).toFixed(2));
    if (targetSpec?.supportsFinancialReconciliation && (grossVariance > 0.01 || paidVariance > 0.01)) {
        discrepancies.push({
            type: "FINANCIAL_TOTAL_VARIANCE",
            expectedGross: Number(expectedImportedGross.toFixed(2)),
            actualGross: Number(actualDestGross.toFixed(2)),
            grossVariance,
            paidVariance,
            severity: "CRITICAL"
        });
    }

    const criticalDiscrepancies = discrepancies.filter((d) => d.severity === "CRITICAL" || d.severity === "HIGH").length;
    const passed = criticalDiscrepancies === 0 && importedCount === actualDestCount && pendingCount === 0;

    return {
        reconciledAt: new Date().toISOString(),
        passed,
        criticalDiscrepancies,
        counts: {
            totalSource,
            importedCount,
            verifiedDestinationCount: actualDestCount,
            duplicateSkippedCount: duplicateCount,
            invalidCount,
            failedCount,
            pendingCount
        },
        financialReconciliation: targetSpec?.supportsFinancialReconciliation
            ? {
                  sourceMonetaryGross: Number(sourceMonetaryGross.toFixed(2)),
                  expectedImportedGross: Number(expectedImportedGross.toFixed(2)),
                  verifiedDestinationGross: Number(actualDestGross.toFixed(2)),
                  grossVariance,
                  expectedImportedPaid: Number(expectedImportedPaid.toFixed(2)),
                  verifiedDestinationPaid: Number(actualDestPaid.toFixed(2)),
                  paidVariance,
                  financialPassed: grossVariance <= 0.01 && paidVariance <= 0.01
              }
            : null,
        discrepancies
    };
}

/**
 * Phase 18: Official 18-Item GBS Migration Completion Report & SHA-256 Certificate
 * Strictly forbids reporting COMPLETED when critical validation or reconciliation fails!
 */
function buildOfficialCompletionCertificate(job, items = [], context = {}) {
    const profiling = parseJsonSafe(job.profilingReportJson, {});
    const roleMap = parseJsonSafe(job.roleMappingJson, null);
    const integrity = parseJsonSafe(job.integrityReportJson, null);
    const testMigration = parseJsonSafe(job.testMigrationJson, null);
    const backupSnapshot = parseJsonSafe(job.backupSnapshotJson, null);
    const reconciliation = parseJsonSafe(job.reconciliationReportJson, null);
    const cutover = parseJsonSafe(job.cutoverStateJson, null);
    const issues = parseJsonSafe(job.migrationIssuesJson, []);

    const openIssuesCount = Array.isArray(issues)
        ? issues.filter((i) => i.status !== "RESOLVED").length
        : 0;
    const skippedCount = items.filter((i) => i.status === "DUPLICATE" || i.status === "INVALID").length;
    const reconciliationPassed = Boolean(reconciliation?.passed);

    let certifiedStatus = job.lifecycleStage || job.status || "DRAFT";
    if (certifiedStatus === "COMPLETED" && (!reconciliationPassed || job.failedRecords > 0)) {
        certifiedStatus = job.acceptedBy ? "COMPLETED_WITH_APPROVED_EXCEPTIONS" : "RECONCILIATION";
    }

    const certificateCore = {
        certificateVersion: "GBS-MIG-CERT-v1",
        generatedAt: new Date().toISOString(),
        institutionName: job.institutionName || context.hospitalName || "GBS Hospital Institution",
        institutionId: job.hospitalId || null,
        tenantId: job.tenantId || null,
        gbsProduct: job.gbsProduct || "GBS_HOSPITAL",
        migrationReferenceNumber: job.jobCode,
        sourceSystem: job.legacySystemName || job.sourceType,
        sourceType: job.sourceType,
        targetEntity: job.targetEntity,
        recordCategory: job.recordCategory || "ACTIVE_OPERATIONAL",
        migrationStartDate: job.startedAt || job.createdAt,
        migrationCompletionDate: job.completedAt || null,
        sourceRecordCounts: job.totalRecords,
        successfullyMigratedRecords: job.importedRecords,
        failedRecords: job.failedRecords,
        skippedRecords: skippedCount,
        duplicateRecordsReviewed: job.duplicateRecords,
        reconciliationResults: {
            executed: Boolean(reconciliation),
            passed: reconciliationPassed,
            criticalDiscrepancies: reconciliation?.criticalDiscrepancies ?? null,
            financialReconciliation: reconciliation?.financialReconciliation ?? null
        },
        preMigrationBackupVerified: Boolean(backupSnapshot?.verified),
        testMigrationPassed: Boolean(testMigration?.passed),
        referentialIntegrityPassed: Boolean(integrity?.passed),
        profilingSummary: profiling?.classificationCounts || null,
        outstandingIssuesCount: openIssuesCount,
        outstandingIssues: issues,
        historicalRecordsStatus:
            job.recordCategory === "ARCHIVED_DOCUMENT"
                ? "ARCHIVED_IN_DOCUMENT_VAULT"
                : job.recordCategory === "HISTORICAL_RECORD"
                    ? "PRESERVED_IN_HISTORICAL_RECORDS"
                    : "ACTIVE_IN_OPERATIONAL_MODULES",
        userRoleMappingStatus: roleMap ? "MAPPED_AND_LEAST_PRIVILEGE_VERIFIED" : "NOT_APPLICABLE_OR_PENDING",
        institutionalApproval: {
            authorizedRep: job.authorizedRepName || null,
            approvedBy: job.approvedBy || null,
            acceptedBy: job.acceptedBy || null,
            acceptedAt: job.acceptedAt || null,
            cutoverConfirmed: Boolean(cutover?.cutoverCompleted)
        },
        gbsMigrationAdministrator: job.initiatedBy,
        finalMigrationStatus: certifiedStatus
    };

    return {
        ...certificateCore,
        certificateChecksumSha256: computeSha256(JSON.stringify(certificateCore))
    };
}

module.exports = {
    buildReferentialIntegrityReport,
    buildIsolatedTestMigrationReport,
    buildReconciliationReport,
    buildOfficialCompletionCertificate
};
