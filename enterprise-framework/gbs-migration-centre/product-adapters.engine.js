"use strict";

/*
================================================================================
GBS COMPANY — DATA MIGRATION CENTRE
PRODUCT ADAPTERS REGISTRY (CommonJS Only)
One central GBS migration capability serving GBS Hospital, School, Examination,
Real Estate, Network Security, and Company via specialized product adapters.
LOCATION: enterprise-framework/gbs-migration-centre/product-adapters.engine.js
================================================================================
*/

const CANONICAL_MIGRATION_STATUSES = Object.freeze([
    "DRAFT",
    "ASSESSMENT_IN_PROGRESS",
    "DATA_EXTRACTION",
    "DATA_PREPARATION",
    "MAPPING_IN_PROGRESS",
    "VALIDATION",
    "TEST_MIGRATION",
    "AWAITING_APPROVAL",
    "READY_FOR_PRODUCTION",
    "PRODUCTION_MIGRATION",
    "RECONCILIATION",
    "AWAITING_INSTITUTIONAL_ACCEPTANCE",
    "COMPLETED",
    "COMPLETED_WITH_APPROVED_EXCEPTIONS",
    "FAILED",
    "ROLLED_BACK"
]);

const RECORD_CATEGORIES = Object.freeze([
    { code: "ACTIVE_OPERATIONAL", label: "Current Operational Records (Active GBS Modules)" },
    { code: "HISTORICAL_RECORD", label: "Historical Records (Searchable Institutional Continuity)" },
    { code: "ARCHIVED_DOCUMENT", label: "Archived Documents (Document Vault & Retention)" }
]);

const GBS_PRODUCT_CATALOG = Object.freeze([
    {
        code: "GBS_HOSPITAL",
        name: "GBS Hospital Management System",
        status: "ACTIVE_ADAPTER",
        domains: [
            "Patients & MPI",
            "Staff & Roles",
            "Pharmacy & Inventory",
            "Billing Tariffs",
            "Clinical Encounters & Appointments",
            "Financial Invoices & Payments",
            "Clinical Histories",
            "Archived Documents"
        ]
    },
    {
        code: "GBS_SCHOOL",
        name: "GBS School Management System",
        status: "REGISTERED_ADAPTER_SPEC",
        domains: ["Students", "Staff", "Classes", "Fees & Payments", "Attendance", "Results"]
    },
    {
        code: "GBS_EXAMINATION",
        name: "GBS Examination System",
        status: "REGISTERED_ADAPTER_SPEC",
        domains: ["Candidates", "Subjects", "Registrations", "Results", "Certificates"]
    },
    {
        code: "GBS_REAL_ESTATE",
        name: "GBS Real Estate Management System",
        status: "REGISTERED_ADAPTER_SPEC",
        domains: ["Properties", "Landlords", "Tenants", "Agreements", "Rent Payments"]
    },
    {
        code: "GBS_NETWORK_SECURITY",
        name: "GBS Network Security Monitoring System",
        status: "REGISTERED_ADAPTER_SPEC",
        domains: ["Organizations", "Assets", "Network Inventory", "Security Events"]
    },
    {
        code: "GBS_COMPANY",
        name: "GBS Enterprise Company System",
        status: "REGISTERED_ADAPTER_SPEC",
        domains: ["Employees", "Departments", "Finances", "Operations"]
    }
]);

const HOSPITAL_TARGET_ENTITIES = {
    PATIENTS: {
        label: "Patients (Master Patient Index)",
        table: "Patient",
        requiredFields: ["firstName", "lastName", "gender", "dateOfBirth"],
        supportsFinancialReconciliation: false,
        requiresParentPatient: false,
        fields: [
            { key: "legacySourceId", label: "Legacy Patient / Folder ID", type: "string", required: false },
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
        supportsFinancialReconciliation: true,
        monetaryField: "unitPrice",
        requiresParentPatient: false,
        fields: [
            { key: "legacySourceId", label: "Legacy Stock SKU / ID", type: "string", required: false },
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
        supportsFinancialReconciliation: true,
        monetaryField: "standardCashPrice",
        requiresParentPatient: false,
        fields: [
            { key: "legacySourceId", label: "Legacy Tariff Ref", type: "string", required: false },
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
        supportsFinancialReconciliation: false,
        requiresParentPatient: false,
        fields: [
            { key: "legacySourceId", label: "Legacy Staff / Employee ID", type: "string", required: false },
            { key: "firstName", label: "First Name", type: "string", required: true },
            { key: "lastName", label: "Last Name", type: "string", required: true },
            { key: "role", label: "Operational Role", type: "string", required: true },
            { key: "email", label: "Official Email", type: "string", required: false },
            { key: "licenseNumber", label: "Council License PIN", type: "string", required: false },
            { key: "department", label: "Department", type: "string", required: false }
        ]
    },
    CLINICAL_ENCOUNTERS: {
        label: "Patient Visits, Encounters & OPD Appointments",
        table: "PatientEncounter",
        requiredFields: ["patientRef", "encounterType", "visitDate"],
        supportsFinancialReconciliation: false,
        requiresParentPatient: true,
        fields: [
            { key: "legacySourceId", label: "Legacy Encounter / Appointment ID", type: "string", required: false },
            { key: "patientRef", label: "Patient MRN / National ID / Legacy ID", type: "string", required: true },
            { key: "encounterType", label: "Encounter Type (OUTPATIENT/INPATIENT/EMERGENCY/FOLLOWUP)", type: "string", required: true },
            { key: "visitDate", label: "Visit / Appointment Date (YYYY-MM-DD)", type: "date", required: true },
            { key: "status", label: "Status (OPEN/COMPLETED/CANCELLED)", type: "string", required: false },
            { key: "chiefComplaint", label: "Chief Complaint / Reason", type: "string", required: false },
            { key: "notes", label: "Clinical Visit Notes", type: "string", required: false }
        ]
    },
    FINANCIAL_RECORDS: {
        label: "Financial Bills, Balances & Payment Histories",
        table: "PatientBill",
        requiredFields: ["patientRef", "grossAmount"],
        supportsFinancialReconciliation: true,
        monetaryField: "grossAmount",
        paidField: "paidAmount",
        requiresParentPatient: true,
        fields: [
            { key: "legacySourceId", label: "Legacy Invoice / Bill Number", type: "string", required: false },
            { key: "patientRef", label: "Patient MRN / National ID / Legacy ID", type: "string", required: true },
            { key: "billDate", label: "Invoice Date (YYYY-MM-DD)", type: "date", required: false },
            { key: "payorType", label: "Payor Type (CASH/NHIS/PRIVATE_INSURANCE/SPLIT)", type: "string", required: false },
            { key: "grossAmount", label: "Gross Invoice Amount", type: "number", required: true },
            { key: "paidAmount", label: "Paid Amount", type: "number", required: false },
            { key: "paymentMethod", label: "Payment Method (CASH/MOBILE_MONEY/BANK_CARD/BANK_TRANSFER)", type: "string", required: false },
            { key: "description", label: "Financial Description", type: "string", required: false }
        ]
    },
    CLINICAL_HISTORIES: {
        label: "Historical Medical Records & Clinical Histories",
        table: "PatientMedicalRecord",
        requiredFields: ["patientRef", "recordType", "title"],
        supportsFinancialReconciliation: false,
        requiresParentPatient: true,
        defaultRecordCategory: "HISTORICAL_RECORD",
        fields: [
            { key: "legacySourceId", label: "Legacy Clinical History Ref", type: "string", required: false },
            { key: "patientRef", label: "Patient MRN / National ID / Legacy ID", type: "string", required: true },
            { key: "recordType", label: "Record Type (DIAGNOSIS/LAB_SUMMARY/SURGICAL_HISTORY/ALLERGY)", type: "string", required: true },
            { key: "title", label: "Clinical Record Title", type: "string", required: true },
            { key: "diagnosis", label: "Diagnosis / Summary", type: "string", required: false },
            { key: "treatment", label: "Treatment Given", type: "string", required: false },
            { key: "medication", label: "Historical Medications", type: "string", required: false },
            { key: "doctorName", label: "Attending Clinician", type: "string", required: false },
            { key: "recordDate", label: "Historical Date (YYYY-MM-DD)", type: "date", required: false }
        ]
    },
    ARCHIVED_DOCUMENTS: {
        label: "Archived Historical Documents & Scanned Records",
        table: "HospitalDocument",
        requiredFields: ["title"],
        supportsFinancialReconciliation: false,
        requiresParentPatient: false,
        defaultRecordCategory: "ARCHIVED_DOCUMENT",
        fields: [
            { key: "legacySourceId", label: "Legacy Document Ref", type: "string", required: false },
            { key: "patientRef", label: "Linked Patient MRN / Legacy ID (Optional)", type: "string", required: false },
            { key: "title", label: "Document Title", type: "string", required: true },
            { key: "category", label: "Category (MEDICAL_RECORD/FINANCIAL_ARCHIVE/LAB_REPORT/ADMIN_ARCHIVE)", type: "string", required: false },
            { key: "fileName", label: "Original File Name", type: "string", required: false },
            { key: "retentionYears", label: "Retention Years", type: "number", required: false },
            { key: "contentNotes", label: "Extracted Text / Summary Notes", type: "string", required: false }
        ]
    }
};

module.exports = {
    CANONICAL_MIGRATION_STATUSES,
    RECORD_CATEGORIES,
    GBS_PRODUCT_CATALOG,
    HOSPITAL_TARGET_ENTITIES
};
