"use strict";

/*
================================================================================
GBS COMPANY — DATA MIGRATION CENTRE
SOURCE DATA PROFILER, DETERMINISTIC TRANSFORMATION & LEAST-PRIVILEGE ROLE
MAPPING ENGINE (CommonJS Only)
LOCATION: enterprise-framework/gbs-migration-centre/profiler-and-transformer.engine.js
================================================================================
*/

const QUALITY_CLASSIFICATIONS = Object.freeze([
    "VALID",
    "INCOMPLETE",
    "DUPLICATED",
    "INCONSISTENT",
    "INVALID",
    "UNRECOGNIZED",
    "REQUIRES_CLARIFICATION"
]);

const GBS_HOSPITAL_VALID_ROLES = Object.freeze([
    "ADMINISTRATOR",
    "HOSPITAL_DIRECTOR",
    "DOCTOR",
    "SURGEON",
    "DENTIST",
    "EYE_DOCTOR",
    "RADIOLOGIST",
    "NURSE",
    "PHARMACIST",
    "LAB_TECHNICIAN",
    "RECEPTIONIST",
    "FOLDER_RETRIEVER",
    "ACCOUNTANT",
    "HR_MANAGER",
    "PATIENT"
]);

// Security rule (Phase 6): NEVER auto-map legacy accounts into DEVELOPER or retired SUPER_ADMIN!
const FORBIDDEN_AUTO_MAP_ROLES = new Set(["DEVELOPER", "SUPER_ADMIN", "ROOT", "SYSTEM_OWNER"]);

const LEGACY_ROLE_SYNONYMS = Object.freeze({
    FINANCE_OFFICER: "ACCOUNTANT",
    BURSAR: "ACCOUNTANT",
    ACCOUNTS_OFFICER: "ACCOUNTANT",
    CASHIER: "ACCOUNTANT",
    MEDICAL_OFFICER: "DOCTOR",
    PHYSICIAN: "DOCTOR",
    CLINICAL_OFFICER: "DOCTOR",
    MATRON: "NURSE",
    NURSING_OFFICER: "NURSE",
    MIDWIFE: "NURSE",
    FRONT_DESK: "RECEPTIONIST",
    RECORDS_OFFICER: "FOLDER_RETRIEVER",
    MEDICAL_RECORDS: "FOLDER_RETRIEVER",
    LAB_SCIENTIST: "LAB_TECHNICIAN",
    DISPENSER: "PHARMACIST",
    PHARMACY_TECHNICIAN: "PHARMACIST",
    HR_OFFICER: "HR_MANAGER",
    HUMAN_RESOURCES: "HR_MANAGER",
    MEDICAL_DIRECTOR: "HOSPITAL_DIRECTOR",
    CHIEF_MEDICAL_DIRECTOR: "HOSPITAL_DIRECTOR",
    HOSPITAL_ADMIN: "ADMINISTRATOR",
    FACILITY_ADMIN: "ADMINISTRATOR",
    ADMIN: "ADMINISTRATOR",
    SUPER_ADMIN: "ADMINISTRATOR" // Strict least-privilege cap: never elevate to DEVELOPER
});

function inferScalarType(values = []) {
    const nonEmpty = values.map((v) => String(v ?? "").trim()).filter(Boolean);
    if (nonEmpty.length === 0) return "empty";
    let numericCount = 0;
    let dateCount = 0;
    let emailCount = 0;
    for (const v of nonEmpty.slice(0, 50)) {
        if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) emailCount += 1;
        const cleanedNum = v.replace(/^(GHS|USD|EUR|GBP|NGN|KES|ZAR|₹|\$|€|£)\s*/i, "").replace(/,/g, "");
        if (/^-?\d+(\.\d+)?$/.test(cleanedNum)) numericCount += 1;
        else if (/^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})$/.test(v)) dateCount += 1;
    }
    const n = Math.min(nonEmpty.length, 50);
    if (emailCount / n >= 0.7) return "email";
    if (numericCount / n >= 0.8) return "number_or_currency";
    if (dateCount / n >= 0.7) return "date";
    return "text";
}

/**
 * Generates a full 7-category Source Data Profiling & Assessment Report (Folder 4 Pages 23-24)
 */
function profileSourceDataset(records = [], targetSpec = null) {
    const total = Array.isArray(records) ? records.length : 0;
    const headerSet = new Set();
    for (const r of records || []) {
        if (r && typeof r === "object") {
            for (const k of Object.keys(r)) headerSet.add(k);
        }
    }
    const columns = Array.from(headerSet);

    const columnProfiles = columns.map((col) => {
        const vals = records.map((r) => (r ? r[col] : undefined));
        const missingCount = vals.filter((v) => v === undefined || v === null || String(v).trim() === "").length;
        const uniqueValues = new Set(
            vals.filter((v) => v !== undefined && v !== null && String(v).trim() !== "").map((v) => String(v).trim().toLowerCase())
        );
        const rawDateStyles = new Set();
        for (const v of vals) {
            const s = String(v ?? "").trim();
            if (/^\d{4}-\d{2}-\d{2}/.test(s)) rawDateStyles.add("ISO_YYYY_MM_DD");
            else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) rawDateStyles.add("SLASH_DMY_OR_MDY");
            else if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(s)) rawDateStyles.add("DASH_DMY");
        }
        return {
            column: col,
            inferredType: inferScalarType(vals),
            missingCount,
            uniqueCount: uniqueValues.size,
            dateFormatsDetected: Array.from(rawDateStyles)
        };
    });

    const classificationCounts = {
        VALID: 0,
        INCOMPLETE: 0,
        DUPLICATED: 0,
        INCONSISTENT: 0,
        INVALID: 0,
        UNRECOGNIZED: 0,
        REQUIRES_CLARIFICATION: 0
    };

    const rowFindings = [];
    const seenRowSignatures = new Set();

    (records || []).forEach((row, idx) => {
        const rowNum = idx + 1;
        if (!row || typeof row !== "object") {
            classificationCounts.INVALID += 1;
            rowFindings.push({ rowNumber: rowNum, classification: "INVALID", issue: "Unstructured row object" });
            return;
        }
        const entries = Object.entries(row);
        const nonEmptyCount = entries.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "").length;
        if (nonEmptyCount === 0) {
            classificationCounts.INVALID += 1;
            rowFindings.push({ rowNumber: rowNum, classification: "INVALID", issue: "Blank row" });
            return;
        }

        const sig = JSON.stringify(entries.map(([k, v]) => [k.toLowerCase(), String(v ?? "").trim().toLowerCase()]).sort());
        if (seenRowSignatures.has(sig)) {
            classificationCounts.DUPLICATED += 1;
            if (rowFindings.length < 40) {
                rowFindings.push({ rowNumber: rowNum, classification: "DUPLICATED", issue: "Exact duplicate row in source file" });
            }
            return;
        }
        seenRowSignatures.add(sig);

        const missingCells = entries.filter(([, v]) => v === undefined || v === null || String(v).trim() === "").length;
        const mixedDate = entries.some(([, v]) => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(String(v ?? "").trim()));
        const ambiguousPlaceholders = entries.some(([, v]) => /^(unknown|n\/a|tbd|\?+|-+)$/i.test(String(v ?? "").trim()));

        if (ambiguousPlaceholders) {
            classificationCounts.REQUIRES_CLARIFICATION += 1;
            if (rowFindings.length < 40) {
                rowFindings.push({ rowNumber: rowNum, classification: "REQUIRES_CLARIFICATION", issue: "Contains placeholder value (N/A, TBD, Unknown) requiring review" });
            }
        } else if (mixedDate) {
            classificationCounts.INCONSISTENT += 1;
            if (rowFindings.length < 40) {
                rowFindings.push({ rowNumber: rowNum, classification: "INCONSISTENT", issue: "Non-ISO date format detected (will normalize on transform)" });
            }
        } else if (missingCells > Math.floor(entries.length * 0.5)) {
            classificationCounts.INCOMPLETE += 1;
            if (rowFindings.length < 40) {
                rowFindings.push({ rowNumber: rowNum, classification: "INCOMPLETE", issue: "Over half of source columns are empty" });
            }
        } else {
            classificationCounts.VALID += 1;
        }
    });

    const knownTargetKeys = targetSpec?.fields ? new Set(targetSpec.fields.map((f) => f.key.toLowerCase())) : null;
    const unrecognizedColumns = knownTargetKeys
        ? columns.filter((c) => !knownTargetKeys.has(c.toLowerCase()))
        : [];
    if (unrecognizedColumns.length > 0) {
        classificationCounts.UNRECOGNIZED = unrecognizedColumns.length;
    }

    return {
        profiledAt: new Date().toISOString(),
        totalRecords: total,
        totalColumns: columns.length,
        columns: columnProfiles,
        unrecognizedColumns,
        classificationCounts,
        sampleFindings: rowFindings.slice(0, 25)
    };
}

/**
 * Normalize dates safely (supports ISO YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, Excel serial numbers)
 */
function normalizeDateValue(raw) {
    if (raw === undefined || raw === null) return null;
    if (typeof raw === "number" && raw > 20000 && raw < 80000) {
        const epoch = new Date(Date.UTC(1899, 11, 30));
        const d = new Date(epoch.getTime() + raw * 86400000);
        return !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null;
    }
    const str = String(raw).trim();
    if (!str) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(str);
    if (dmy) {
        const dayOrMonth1 = Number(dmy[1]);
        const dayOrMonth2 = Number(dmy[2]);
        const year = Number(dmy[3]);
        // Treat DD/MM/YYYY when first part > 12 or by international standard when <= 31
        const day = dayOrMonth1 > 12 ? dayOrMonth1 : (dayOrMonth2 > 12 ? dayOrMonth2 : dayOrMonth1);
        const month = dayOrMonth1 > 12 ? dayOrMonth2 : (dayOrMonth2 > 12 ? dayOrMonth1 : dayOrMonth2);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        }
    }
    const parsed = new Date(str);
    return !isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : str;
}

/**
 * Strip currency symbols & commas safely without fabricating missing amounts
 */
function normalizeCurrencyNumber(raw) {
    if (raw === undefined || raw === null || String(raw).trim() === "") return raw;
    if (typeof raw === "number") return raw;
    const cleaned = String(raw)
        .replace(/^(GHS|USD|EUR|GBP|NGN|KES|ZAR|GH₵|₵|\$|€|£|₹)\s*/i, "")
        .replace(/,/g, "")
        .trim();
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : raw;
}

/**
 * Apply configurable deterministic field transformations with full audit log
 */
function applyFieldTransformations(mappedData = {}, transformationRules = {}, targetSpec = null) {
    const out = { ...mappedData };
    const transformationsApplied = [];
    const rules = transformationRules && typeof transformationRules === "object" ? transformationRules : {};

    const dateFields = new Set(
        (targetSpec?.fields || []).filter((f) => f.type === "date").map((f) => f.key)
    );
    const numFields = new Set(
        (targetSpec?.fields || []).filter((f) => f.type === "number").map((f) => f.key)
    );

    for (const [key, val] of Object.entries(out)) {
        if (val === undefined || val === null) continue;
        const original = val;
        let next = typeof val === "string" ? val.trim() : val;

        if (dateFields.has(key) && rules.normalizeDates !== false) {
            const iso = normalizeDateValue(next);
            if (iso && iso !== original) {
                next = iso;
                transformationsApplied.push({ field: key, rule: "NORMALIZE_DATE_ISO", from: original, to: next });
            }
        }

        if (numFields.has(key) && rules.normalizeCurrency !== false) {
            const num = normalizeCurrencyNumber(next);
            if (num !== original && Number.isFinite(num)) {
                next = num;
                transformationsApplied.push({ field: key, rule: "NORMALIZE_NUMERIC_CURRENCY", from: original, to: next });
            }
        }

        if (key === "gender" && typeof next === "string") {
            const gUpper = next.toUpperCase();
            if (gUpper === "M") next = "MALE";
            else if (gUpper === "F") next = "FEMALE";
            else if (["MALE", "FEMALE", "OTHER"].includes(gUpper)) next = gUpper;
            if (next !== original) {
                transformationsApplied.push({ field: key, rule: "NORMALIZE_GENDER", from: original, to: next });
            }
        }

        if (key === "phone" && typeof next === "string" && rules.trimWhitespace !== false) {
            const compact = next.replace(/\s+/g, "");
            if (compact !== original) {
                next = compact;
                transformationsApplied.push({ field: key, rule: "COMPACT_PHONE", from: original, to: next });
            }
        }

        if (typeof next === "string" && rules.uppercaseCodes && ["code", "patientRef"].includes(key)) {
            next = next.toUpperCase();
            if (next !== original) {
                transformationsApplied.push({ field: key, rule: "UPPERCASE_CODE", from: original, to: next });
            }
        }

        out[key] = next;
    }

    return { transformedData: out, transformationsApplied };
}

/**
 * Phase 6 Least-Privilege Institutional Role & Permission Mapper
 * - Never auto-grants DEVELOPER / SUPER_ADMIN privileges
 * - Flags password reset activation rather than migrating plaintext passwords
 */
function buildInstitutionalRoleMappings(sourceRoles = [], explicitOverrides = {}) {
    const uniqueInput = Array.from(
        new Set((sourceRoles || []).map((r) => String(r || "").trim()).filter(Boolean))
    );
    const mappings = [];
    const securityWarnings = [];

    for (const legacyRole of uniqueInput) {
        const keyNorm = legacyRole.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
        const requestedTarget = explicitOverrides[legacyRole] || explicitOverrides[keyNorm] || null;
        let mappedRole = requestedTarget
            ? String(requestedTarget).trim().toUpperCase()
            : (LEGACY_ROLE_SYNONYMS[keyNorm] || (GBS_HOSPITAL_VALID_ROLES.includes(keyNorm) ? keyNorm : "RECEPTIONIST"));

        let securityNotice = null;
        if (FORBIDDEN_AUTO_MAP_ROLES.has(keyNorm) || FORBIDDEN_AUTO_MAP_ROLES.has(mappedRole)) {
            mappedRole = "ADMINISTRATOR";
            securityNotice = `Blocked automatic elevation of '${legacyRole}' to system developer/super-admin; capped strictly at institutional ADMINISTRATOR.`;
            securityWarnings.push(securityNotice);
        }

        if (!GBS_HOSPITAL_VALID_ROLES.includes(mappedRole)) {
            mappedRole = "RECEPTIONIST";
            securityNotice = `Unrecognized role '${legacyRole}' safely defaulted to least-privilege RECEPTIONIST pending Admin review.`;
            securityWarnings.push(securityNotice);
        }

        mappings.push({
            legacyRole,
            gbsRole: mappedRole,
            requiresMfa: ["ADMINISTRATOR", "HOSPITAL_DIRECTOR", "HR_MANAGER", "ACCOUNTANT"].includes(mappedRole),
            credentialPolicy: "ACTIVATE_VIA_SECURE_PASSWORD_RESET_NO_PLAINTEXT_IMPORT",
            leastPrivilegeVerified: !FORBIDDEN_AUTO_MAP_ROLES.has(mappedRole),
            securityNotice
        });
    }

    return {
        evaluatedCount: mappings.length,
        validTargetRoles: GBS_HOSPITAL_VALID_ROLES,
        plaintextPasswordsAllowed: false,
        temporaryAccessRevokedOnCutover: true,
        securityWarnings,
        mappings
    };
}

module.exports = {
    QUALITY_CLASSIFICATIONS,
    GBS_HOSPITAL_VALID_ROLES,
    profileSourceDataset,
    normalizeDateValue,
    normalizeCurrencyNumber,
    applyFieldTransformations,
    buildInstitutionalRoleMappings
};
