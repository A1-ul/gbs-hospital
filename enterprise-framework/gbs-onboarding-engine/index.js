"use strict";

/*
================================================================================
GBS ENTERPRISE FRAMEWORK — UNIVERSAL TENANT ONBOARDING & SUBSCRIPTION ENGINE
Shared across all GBS Management Systems (Hospital, School, Church, Bank,
Warehouse, Corporate, Government).
CommonJS Only
LOCATION: enterprise-framework/gbs-onboarding-engine/index.js
================================================================================
*/

const {
    ORGANIZATION_SECTOR_PROFILES,
    resolveSectorProfile,
    validateInternationalPhone
} = require("./sector-profiles.engine");
const {
    TRIAL_DURATION_DAYS,
    SUBSCRIPTION_CYCLES,
    SUBSCRIPTION_PACKAGES,
    resolveSubscriptionPlan
} = require("./subscription-tiers.engine");
const {
    encryptBiometricPayload,
    prepareEncryptedBiometricRecord
} = require("./biometric-identity.engine");

function getOnboardingCatalogue() {
    return {
        trialDurationDays: TRIAL_DURATION_DAYS,
        trialMonths: 3,
        sectors: Object.values(ORGANIZATION_SECTOR_PROFILES),
        cycles: Object.values(SUBSCRIPTION_CYCLES),
        packages: Object.values(SUBSCRIPTION_PACKAGES),
        renewalNotice:
            "Every newly approved organization receives a 3-Month (90-Day) Free Trial. Upon expiration, all institutional data is preserved and non-clinical access locks automatically until renewal (4 Months, 8 Months, 12 Months, or Lifetime)."
    };
}

module.exports = {
    TRIAL_DURATION_DAYS,
    ORGANIZATION_SECTOR_PROFILES,
    SUBSCRIPTION_CYCLES,
    SUBSCRIPTION_PACKAGES,
    getOnboardingCatalogue,
    resolveSectorProfile,
    validateInternationalPhone,
    resolveSubscriptionPlan,
    encryptBiometricPayload,
    prepareEncryptedBiometricRecord
};
