"use strict";

/*
================================================================================
GBS ENTERPRISE FRAMEWORK — SUBSCRIPTION TIERS, 3-MONTH TRIAL & RENEWAL CYCLES
Implements Folder 8 Policy:
- Default Onboarding Trial: 3 Months (90 Days) — saves all data & auto-locks at Day 0
- Mandatory Paid Renewal Cycles: 4 Months (120d), 8 Months (240d), 12 Months (365d), Lifetime (Permanent)
- Enforces Package-Specific User Limits & Authorized Module Entitlements
CommonJS Only
================================================================================
*/

const TRIAL_DURATION_DAYS = 90; // 3-Month Free Trial

const SUBSCRIPTION_CYCLES = Object.freeze({
    THREE_MONTH_TRIAL: {
        code: "3_MONTH_TRIAL",
        planName: "ENTERPRISE_3M_TRIAL",
        label: "3-Month Free Onboarding Trial (90 Days)",
        days: 90,
        months: 3,
        isTrial: true,
        isLifetime: false,
        defaultPriceGhs: 0,
        maxUsersLimit: 50,
        billingCycle: "TRIAL_3M",
        description: "Full 3-month operational trial. All institutional data is preserved and automatically locked upon expiry until renewal."
    },
    FOUR_MONTHS: {
        code: "4_MONTHS",
        planName: "ENTERPRISE_4_MONTHS",
        label: "4 Months Enterprise Subscription (120 Days)",
        days: 120,
        months: 4,
        isTrial: false,
        isLifetime: false,
        defaultPriceGhs: 5500,
        maxUsersLimit: 150,
        billingCycle: "4_MONTHS",
        description: "4-month uninterrupted cloud licensing, automated backups, and multi-department governance."
    },
    EIGHT_MONTHS: {
        code: "8_MONTHS",
        planName: "ENTERPRISE_8_MONTHS",
        label: "8 Months Enterprise Subscription (240 Days)",
        days: 240,
        months: 8,
        isTrial: false,
        isLifetime: false,
        defaultPriceGhs: 10500,
        maxUsersLimit: 350,
        billingCycle: "8_MONTHS",
        description: "8-month enterprise licensing with expanded staff quota and all clinical/management modules."
    },
    TWELVE_MONTHS: {
        code: "12_MONTHS",
        planName: "ENTERPRISE_12_MONTHS",
        label: "12 Months (1 Year) Enterprise Subscription (365 Days)",
        days: 365,
        months: 12,
        isTrial: false,
        isLifetime: false,
        defaultPriceGhs: 15000,
        maxUsersLimit: 1000,
        billingCycle: "12_MONTHS",
        description: "Full annual enterprise license with priority support, analytics, and multi-branch scale."
    },
    LIFETIME: {
        code: "LIFETIME",
        planName: "ENTERPRISE_LIFETIME",
        label: "Lifetime Enterprise Subscription (Permanent License)",
        days: 36500,
        months: null,
        isTrial: false,
        isLifetime: true,
        defaultPriceGhs: 65000,
        maxUsersLimit: 10000,
        billingCycle: "LIFETIME",
        description: "Permanent lifetime license with unrestricted enterprise capacity and never-expiring access."
    }
});

const SUBSCRIPTION_PACKAGES = Object.freeze({
    STARTER_TRIAL: {
        packageCode: "STARTER_TRIAL",
        label: "Starter Trial Package",
        maxUsersLimit: 50,
        includedModules: ["PATIENT_MPI", "CLINICAL_OPD", "PHARMACY", "LABORATORY", "BILLING_NHIA", "HR_ATTENDANCE"]
    },
    STANDARD_CLINICAL: {
        packageCode: "STANDARD_CLINICAL",
        label: "Standard Hospital / Institution Package",
        maxUsersLimit: 200,
        includedModules: ["PATIENT_MPI", "CLINICAL_OPD", "INPATIENT_WARDS", "PHARMACY", "LABORATORY", "RADIOLOGY", "BILLING_NHIA", "HR_ATTENDANCE", "DATA_MIGRATION"]
    },
    ENTERPRISE_FULL: {
        packageCode: "ENTERPRISE_FULL",
        label: "Enterprise All-Modules Suite",
        maxUsersLimit: 1000,
        includedModules: [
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
    LIFETIME_SOVEREIGN: {
        packageCode: "LIFETIME_SOVEREIGN",
        label: "Lifetime Sovereign Multi-Campus License",
        maxUsersLimit: 10000,
        includedModules: ["ALL_MODULES"]
    }
});

const LEGACY_AND_CANONICAL_ALIASES = Object.freeze({
    "3_MONTH_TRIAL": SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL,
    "3_MONTHS_TRIAL": SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL,
    THREE_MONTH_TRIAL: SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL,
    ENTERPRISE_3M_TRIAL: SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL,
    TRIAL: SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL,
    ENTERPRISE_TRIAL: SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL,
    "3_MONTHS": SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL,
    QUARTERLY: SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL,
    "4_MONTHS": SUBSCRIPTION_CYCLES.FOUR_MONTHS,
    FOUR_MONTHS: SUBSCRIPTION_CYCLES.FOUR_MONTHS,
    ENTERPRISE_4_MONTHS: SUBSCRIPTION_CYCLES.FOUR_MONTHS,
    "8_MONTHS": SUBSCRIPTION_CYCLES.EIGHT_MONTHS,
    EIGHT_MONTHS: SUBSCRIPTION_CYCLES.EIGHT_MONTHS,
    ENTERPRISE_8_MONTHS: SUBSCRIPTION_CYCLES.EIGHT_MONTHS,
    "12_MONTHS": SUBSCRIPTION_CYCLES.TWELVE_MONTHS,
    TWELVE_MONTHS: SUBSCRIPTION_CYCLES.TWELVE_MONTHS,
    ENTERPRISE_12_MONTHS: SUBSCRIPTION_CYCLES.TWELVE_MONTHS,
    ANNUAL: SUBSCRIPTION_CYCLES.TWELVE_MONTHS,
    "1_YEAR": SUBSCRIPTION_CYCLES.TWELVE_MONTHS,
    LIFETIME: SUBSCRIPTION_CYCLES.LIFETIME,
    ENTERPRISE_LIFETIME: SUBSCRIPTION_CYCLES.LIFETIME
});

function resolveSubscriptionPlan(rawPlan = "3_MONTH_TRIAL", overrides = {}) {
    const key = String(rawPlan || "3_MONTH_TRIAL").trim().toUpperCase();
    const matched = LEGACY_AND_CANONICAL_ALIASES[key] || null;

    let resolved = matched;
    if (!resolved) {
        if (key === "1_MONTH_TRIAL") {
            resolved = {
                ...SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL,
                code: "1_MONTH_TRIAL",
                planName: "ENTERPRISE_TRIAL",
                days: 30,
                months: 1
            };
        } else if (key === "6_MONTHS" || key === "SEMI_ANNUAL") {
            resolved = {
                ...SUBSCRIPTION_CYCLES.FOUR_MONTHS,
                code: key,
                planName: "SEMI_ANNUAL",
                days: 180,
                months: 6
            };
        } else if (key === "MONTHLY" || key === "ACTIVE_PAID") {
            resolved = {
                ...SUBSCRIPTION_CYCLES.FOUR_MONTHS,
                code: key,
                planName: key === "MONTHLY" ? "MONTHLY" : "ENTERPRISE_PAID",
                days: 30,
                months: 1,
                billingCycle: "MONTHLY"
            };
        } else {
            resolved = SUBSCRIPTION_CYCLES.THREE_MONTH_TRIAL;
        }
    }

    const explicitDays = Number(overrides.days || overrides.trialDays || 0);
    const effectiveDays = explicitDays > 0 ? explicitDays : resolved.days;
    const isLifetime = resolved.isLifetime || effectiveDays >= 36500;
    const pkgKey = String(overrides.packageCode || "").trim().toUpperCase();
    const pkg = SUBSCRIPTION_PACKAGES[pkgKey] || null;

    const maxUsersLimit =
        Number(overrides.maxUsersLimit) > 0
            ? Number(overrides.maxUsersLimit)
            : (pkg?.maxUsersLimit || resolved.maxUsersLimit || 100);

    const authorizedModules =
        Array.isArray(overrides.authorizedModules) && overrides.authorizedModules.length > 0
            ? overrides.authorizedModules
            : (pkg?.includedModules || SUBSCRIPTION_PACKAGES.ENTERPRISE_FULL.includedModules);

    return {
        ...resolved,
        days: effectiveDays,
        isLifetime,
        maxUsersLimit,
        authorizedModules
    };
}

module.exports = {
    TRIAL_DURATION_DAYS,
    SUBSCRIPTION_CYCLES,
    SUBSCRIPTION_PACKAGES,
    resolveSubscriptionPlan
};
