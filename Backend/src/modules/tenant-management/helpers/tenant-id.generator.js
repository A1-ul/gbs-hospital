"use strict";

/*
====================================================
GBS HOSPITAL MANAGEMENT SYSTEM
ENTERPRISE TENANT ID GENERATOR
Generates unique, collision-proof sequence IDs:
- Tenant ID: TEN-2026-000145
- Tenant Code: GBS-ACC-0145
- Institution ID: INS-2026-001245
- Subscription ID: SUB-2026-000145
LOCATION: src/modules/tenant-management/helpers/tenant-id.generator.js
====================================================
*/

const prisma = require("../../../core/database/prisma.client");

/**
 * Generate next sequential tenant identifier numbers
 */
async function generateTenantIdentifiers() {
    const year = new Date().getFullYear();
    const totalTenants = await prisma.tenant.count();
    let nextSeq = totalTenants + 1;

    while (true) {
        const tenantSeq = String(nextSeq).padStart(6, "0");
        const accSeq = String(nextSeq).padStart(4, "0");
        const insSeq = String(nextSeq + 1000).padStart(6, "0");

        const tenantId = `TEN-${year}-${tenantSeq}`;
        const tenantCode = `GBS-ACC-${accSeq}`;
        const institutionId = `INS-${year}-${insSeq}`;

        const [existingTenant, existingHospital] = await Promise.all([
            prisma.tenant.findFirst({
                where: {
                    OR: [{ tenantId }, { tenantCode }, { institutionId }]
                },
                select: { id: true }
            }),
            prisma.hospital.findFirst({
                where: {
                    OR: [{ code: tenantCode }, { registrationNumber: `${tenantCode}-REG` }]
                },
                select: { id: true }
            })
        ]);

        if (!existingTenant && !existingHospital) {
            return {
                tenantId,
                tenantCode,
                institutionId
            };
        }
        nextSeq += 1;
    }
}

/**
 * Generate sequential subscription ID
 */
async function generateSubscriptionIdentifier() {
    const year = new Date().getFullYear();
    const totalSubs = await prisma.tenantSubscription.count();
    let nextSeq = totalSubs + 1;

    while (true) {
        const subSeq = String(nextSeq).padStart(6, "0");
        const subscriptionId = `SUB-${year}-${subSeq}`;
        const existingSub = await prisma.tenantSubscription.findFirst({
            where: { subscriptionId },
            select: { id: true }
        });
        if (!existingSub) {
            return subscriptionId;
        }
        nextSeq += 1;
    }
}

module.exports = {
    generateTenantIdentifiers,
    generateSubscriptionIdentifier
};
