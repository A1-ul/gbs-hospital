"use strict";

/*
================================================================================
GBS ENTERPRISE FRAMEWORK — UNIVERSAL SECTOR & ORGANIZATION PROFILES
Supports All 7 GBS System Sectors (Hospital, School, Church, Bank, Warehouse,
Company, Government) with Adaptive Organization Fields & Required Documents
CommonJS Only
================================================================================
*/

const ORGANIZATION_SECTOR_PROFILES = Object.freeze({
    HOSPITAL: {
        sectorCode: "HOSPITAL",
        gbsSystemCode: "GBS_HOSPITAL",
        label: "Hospital / Healthcare Facility",
        defaultInstitutionType: "PRIVATE_HOSPITAL",
        subTypes: [
            { code: "PRIVATE_HOSPITAL", label: "Private Hospital" },
            { code: "GOVERNMENT_HOSPITAL", label: "Government Hospital" },
            { code: "TEACHING_HOSPITAL", label: "Teaching / Tertiary Hospital" },
            { code: "SPECIALIST_CLINIC", label: "Specialist Clinic & Medical Center" }
        ],
        requiredAdaptiveFields: [
            { key: "departmentsCount", label: "Number of Departments", type: "number", required: true },
            { key: "doctorsCount", label: "Number of Doctors / Clinicians", type: "number", required: true },
            { key: "branchesCount", label: "Number of Branches / Satellites", type: "number", required: true }
        ],
        requiredDocuments: [
            "Hospital Business Registration Certificate",
            "HeFRA / Ministry of Health Operating License",
            "Proof of Authorized Executive Identity",
            "Official Hospital Logo",
            "Hospital Facility / Premises Photograph"
        ],
        availableModules: [
            "PATIENT_MPI",
            "CLINICAL_OPD",
            "INPATIENT_WARDS",
            "PHARMACY",
            "LABORATORY",
            "RADIOLOGY",
            "SURGERY",
            "EMERGENCY_EMS",
            "BLOOD_BANK",
            "BILLING_NHIA",
            "HR_ATTENDANCE",
            "DATA_MIGRATION"
        ]
    },
    SCHOOL: {
        sectorCode: "SCHOOL",
        gbsSystemCode: "GBS_SCHOOL",
        label: "School / Educational Institution",
        defaultInstitutionType: "SCHOOL",
        subTypes: [
            { code: "BASIC_SCHOOL", label: "Basic / Primary School" },
            { code: "SENIOR_HIGH", label: "Senior High / Secondary School" },
            { code: "TERTIARY_COLLEGE", label: "University / Polytechnic / College" }
        ],
        requiredAdaptiveFields: [
            { key: "studentsCount", label: "Total Enrolled Students", type: "number", required: true },
            { key: "teachersCount", label: "Number of Teachers / Faculty", type: "number", required: true },
            { key: "campusesCount", label: "Number of Campuses", type: "number", required: true }
        ],
        requiredDocuments: [
            "Educational Institution Registration Certificate",
            "Ministry of Education / Accreditation License",
            "Proof of Headmaster / Executive Identity",
            "Official School Crest / Logo",
            "Campus Photograph"
        ],
        availableModules: ["ADMISSIONS", "ACADEMICS", "EXAMS_GRADING", "SCHOOL_FEES", "LIBRARY", "HR_ATTENDANCE", "DATA_MIGRATION"]
    },
    CHURCH: {
        sectorCode: "CHURCH",
        gbsSystemCode: "GBS_CHURCH",
        label: "Church / Faith Organization",
        defaultInstitutionType: "CHURCH",
        subTypes: [{ code: "CHURCH", label: "Church / Ministry Headquarters" }],
        requiredAdaptiveFields: [
            { key: "membersCount", label: "Number of Members", type: "number", required: true },
            { key: "pastorsCount", label: "Number of Pastors / Ministers", type: "number", required: true },
            { key: "branchesCount", label: "Number of Branches / Parishes", type: "number", required: true }
        ],
        requiredDocuments: [
            "Religious Organization Registration Certificate",
            "Trustees / Denomination Authorization Letter",
            "Proof of Authorized Overseer Identity",
            "Official Church Emblem / Logo",
            "Sanctuary / Premises Photograph"
        ],
        availableModules: ["MEMBERSHIP", "TITHES_OFFERINGS", "BRANCHES", "EVENTS", "ATTENDANCE", "DATA_MIGRATION"]
    },
    BANK: {
        sectorCode: "BANK",
        gbsSystemCode: "GBS_BANK",
        label: "Bank / Microfinance Institution",
        defaultInstitutionType: "BANK",
        subTypes: [{ code: "BANK", label: "Commercial / Rural Bank or MFI" }],
        requiredAdaptiveFields: [
            { key: "branchesCount", label: "Number of Branches", type: "number", required: true },
            { key: "bankingServices", label: "Core Banking Services Offered", type: "text", required: true }
        ],
        requiredDocuments: [
            "Certificate of Incorporation",
            "Central Bank Operating License",
            "Proof of Executive Identity",
            "Official Corporate Logo",
            "Headquarters Premises Photograph"
        ],
        availableModules: ["CORE_BANKING", "LOANS", "TELLER_CASH", "AML_AUDIT", "HR_ATTENDANCE", "DATA_MIGRATION"]
    },
    WAREHOUSE: {
        sectorCode: "WAREHOUSE",
        gbsSystemCode: "GBS_WAREHOUSE",
        label: "Warehouse & Logistics Hub",
        defaultInstitutionType: "WAREHOUSE",
        subTypes: [{ code: "WAREHOUSE", label: "Distribution / Fulfillment Warehouse" }],
        requiredAdaptiveFields: [
            { key: "warehousesCount", label: "Number of Warehouses", type: "number", required: true },
            { key: "employeesCount", label: "Number of Employees", type: "number", required: true },
            { key: "productsCount", label: "Estimated SKU / Product Count", type: "number", required: true }
        ],
        requiredDocuments: [
            "Business Registration Certificate",
            "Warehouse Operating / Safety Permit",
            "Proof of Operations Executive Identity",
            "Official Brand Logo",
            "Warehouse Exterior Photograph"
        ],
        availableModules: ["INVENTORY", "DISPATCH_FLEET", "PROCUREMENT", "BILLING", "HR_ATTENDANCE", "DATA_MIGRATION"]
    },
    COMPANY: {
        sectorCode: "COMPANY",
        gbsSystemCode: "GBS_COMPANY",
        label: "Corporate Enterprise / Company",
        defaultInstitutionType: "COMPANY",
        subTypes: [{ code: "COMPANY", label: "Private / Public Corporation" }],
        requiredAdaptiveFields: [
            { key: "employeesCount", label: "Number of Employees", type: "number", required: true },
            { key: "departmentsCount", label: "Number of Departments", type: "number", required: true },
            { key: "branchesCount", label: "Number of Branches", type: "number", required: true }
        ],
        requiredDocuments: [
            "Certificate of Incorporation / Business Registration",
            "Sector Operating License (if applicable)",
            "Proof of Authorized Director Identity",
            "Official Company Logo",
            "Office Premises Photograph"
        ],
        availableModules: ["OPERATIONS", "FINANCE_LEDGER", "PROCUREMENT", "PAYROLL_HR", "ATTENDANCE", "DATA_MIGRATION"]
    },
    GOVERNMENT: {
        sectorCode: "GOVERNMENT",
        gbsSystemCode: "GBS_GOVERNMENT",
        label: "Government Ministry / Agency",
        defaultInstitutionType: "GOVERNMENT",
        subTypes: [{ code: "GOVERNMENT", label: "Public Sector Ministry / Agency / MMDA" }],
        requiredAdaptiveFields: [
            { key: "departmentsCount", label: "Number of Directorates / Departments", type: "number", required: true },
            { key: "officesCount", label: "Number of Regional / District Offices", type: "number", required: true },
            { key: "authorizedPersonnelCount", label: "Authorized Personnel Count", type: "number", required: true }
        ],
        requiredDocuments: [
            "Statutory Establishment Charter / Mandate Letter",
            "Official Agency Accreditation Authorization",
            "Proof of Authorized Public Official Identity",
            "Official Agency Crest / Logo",
            "Premises Photograph"
        ],
        availableModules: ["RECORDS_REGISTRY", "PUBLIC_FINANCE", "HR_CIVIL_STAFF", "ATTENDANCE", "AUDIT_COMPLIANCE", "DATA_MIGRATION"]
    }
});

const HOSPITAL_SUBTYPE_SET = new Set([
    "HOSPITAL",
    "GENERAL_HOSPITAL",
    "PRIVATE_HOSPITAL",
    "GOVERNMENT_HOSPITAL",
    "TEACHING_HOSPITAL",
    "SPECIALIST_CLINIC"
]);

function resolveSectorProfile(rawTypeOrSector = "HOSPITAL") {
    const key = String(rawTypeOrSector || "HOSPITAL").trim().toUpperCase();
    if (HOSPITAL_SUBTYPE_SET.has(key) || key === "GBS_HOSPITAL") {
        return ORGANIZATION_SECTOR_PROFILES.HOSPITAL;
    }
    const direct = ORGANIZATION_SECTOR_PROFILES[key];
    if (direct) return direct;
    const bySystem = Object.values(ORGANIZATION_SECTOR_PROFILES).find((s) => s.gbsSystemCode === key);
    return bySystem || ORGANIZATION_SECTOR_PROFILES.HOSPITAL;
}

function validateInternationalPhone(rawPhone) {
    const trimmed = String(rawPhone || "").trim();
    if (!trimmed) {
        return { valid: false, reason: "Phone number is required." };
    }
    const cleaned = trimmed.replace(/[\s\-().]/g, "");
    if (!/^\+?\d{7,16}$/.test(cleaned)) {
        return {
            valid: false,
            reason: "Enter a valid local or international phone number (7–16 digits, optional leading +)."
        };
    }
    return { valid: true, normalized: cleaned };
}

module.exports = {
    ORGANIZATION_SECTOR_PROFILES,
    resolveSectorProfile,
    validateInternationalPhone
};
