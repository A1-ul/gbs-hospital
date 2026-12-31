"use strict";

/*
====================================================
GBS HOSPITAL MANAGEMENT SYSTEM
ENTERPRISE TENANT MANAGEMENT & ONBOARDING SERVICE
Absolute Developer Authority - Automated Provisioning
Real-Time Countdown & Facility GPS Telemetry
LOCATION: src/modules/tenant-management/tenant-management.service.js
====================================================
*/

const crypto = require("crypto");
const prisma = require("../../core/database/prisma.client");
const { hashPassword } = require("../../core/security/password");
const { generateTenantIdentifiers, generateSubscriptionIdentifier } = require("./helpers/tenant-id.generator");
const { calculateCountdown } = require("./helpers/countdown.engine");
const { emailAdapter } = require("../../core/integration");
const {
    getOnboardingCatalogue,
    resolveSectorProfile,
    validateInternationalPhone,
    resolveSubscriptionPlan,
    prepareEncryptedBiometricRecord
} = require("../../../../enterprise-framework/gbs-onboarding-engine");
const AppError = require("../../core/errors/app.error");
const logger = require("../../core/utils/logger");

const OTP_CHALLENGE_KEY_PREFIX = "ONBOARDING_OTP_";

async function sendOnboardingOtp({ email, phone, organizationName } = {}) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new AppError("A valid administrator or executive email is required for OTP verification.", 400, "INVALID_OTP_EMAIL");
    }

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = crypto.createHash("sha256").update(`${cleanEmail}:${code}`).digest("hex");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const challengeToken = crypto.randomBytes(16).toString("hex");
    const configKey = `${OTP_CHALLENGE_KEY_PREFIX}${challengeToken}`;

    await prisma.systemConfiguration.upsert({
        where: { configKey },
        update: {
            configValue: {
                email: cleanEmail,
                phone: phone || null,
                codeHash,
                verified: false,
                attempts: 0,
                expiresAt: expiresAt.toISOString()
            }
        },
        create: {
            configKey,
            category: "ONBOARDING_OTP",
            description: `Onboarding OTP challenge for ${cleanEmail}`,
            configValue: {
                email: cleanEmail,
                phone: phone || null,
                codeHash,
                verified: false,
                attempts: 0,
                expiresAt: expiresAt.toISOString()
            }
        }
    });

    let emailSent = false;
    try {
        if (emailAdapter && typeof emailAdapter.sendEmail === "function") {
            const sendRes = await emailAdapter.sendEmail({
                to: cleanEmail,
                subject: `GBS Onboarding Verification Code — ${organizationName || "Organization Registration"}`,
                text: `Your GBS Universal Onboarding OTP verification code is ${code}. It expires in 15 minutes.`
            });
            emailSent = Boolean(sendRes && (sendRes.delivered || sendRes.sent || sendRes.ok));
        }
    } catch (_mailErr) {
        emailSent = false;
    }

    return {
        challengeToken,
        email: cleanEmail,
        expiresAt: expiresAt.toISOString(),
        deliveryMode: emailSent ? "EMAIL_SENT" : "SERVER_CHALLENGE_FALLBACK",
        verificationCode: emailSent ? undefined : code,
        message: emailSent
            ? `Verification code sent to ${cleanEmail}.`
            : "External SMTP is not configured on this server; enter the displayed server security verification code to verify your contact."
    };
}

async function verifyOnboardingOtp({ challengeToken, code, email } = {}) {
    const token = String(challengeToken || "").trim();
    const rawCode = String(code || "").trim();
    if (!token || !rawCode) {
        throw new AppError("Challenge token and 6-digit verification code are required.", 400, "MISSING_OTP_INPUT");
    }

    const configKey = `${OTP_CHALLENGE_KEY_PREFIX}${token}`;
    const record = await prisma.systemConfiguration.findUnique({ where: { configKey } });
    if (!record || !record.configValue) {
        throw new AppError("OTP challenge session not found or expired.", 404, "OTP_CHALLENGE_NOT_FOUND");
    }

    const val = record.configValue;
    if (new Date(val.expiresAt) <= new Date()) {
        throw new AppError("Verification code expired. Request a new OTP code.", 410, "OTP_EXPIRED");
    }

    if (email && String(email).trim().toLowerCase() !== String(val.email).toLowerCase()) {
        throw new AppError("Verification email does not match OTP challenge.", 400, "OTP_EMAIL_MISMATCH");
    }

    const expectedHash = crypto.createHash("sha256").update(`${String(val.email).toLowerCase()}:${rawCode}`).digest("hex");
    if (expectedHash !== val.codeHash) {
        await prisma.systemConfiguration.update({
            where: { configKey },
            data: { configValue: { ...val, attempts: Number(val.attempts || 0) + 1 } }
        });
        throw new AppError("Invalid OTP verification code.", 400, "INVALID_OTP_CODE");
    }

    await prisma.systemConfiguration.update({
        where: { configKey },
        data: { configValue: { ...val, verified: true, verifiedAt: new Date().toISOString() } }
    });

    return {
        verified: true,
        challengeToken: token,
        email: val.email,
        verifiedAt: new Date().toISOString()
    };
}

/**
 * Register a new Institution.
 * Sets status to PENDING awaiting Developer review and approval.
 */
async function registerTenant(data) {
    const normalizedInput = {
        ...data,
        name: data.name || data.institutionName || data.organizationName,
        officialEmail: data.officialEmail || data.administratorEmail,
        officialPhone: data.officialPhone || data.phone || data.administratorPhone,
        licenseNumber: data.licenseNumber || data.businessLicenseNumber || null,
        taxId: data.taxId || data.taxIdentificationNumber || null,
        adminName: data.adminName || data.administratorName || data.representativeName,
        adminEmail: data.adminEmail || data.administratorEmail,
        adminPhone: data.adminPhone || data.administratorPhone || data.officialPhone
    };

    const {
        name,
        type = "GENERAL_HOSPITAL",
        organizationCategory,
        gbsSystemCode,
        estimatedSize,
        sectorProfile,
        documentsMetadata,
        country,
        region,
        city,
        address,
        latitude,
        longitude,
        officialEmail,
        officialPhone,
        website,
        registrationNumber,
        licenseNumber,
        taxId,
        logoUrl,
        representativeName,
        representativePosition,
        representativeEmail,
        representativePhone,
        executiveCountryOfId,
        biometricConsentAccepted = false,
        faceImageDataUrl,
        faceTemplateHash,
        livenessVerified = false,
        livenessChecks,
        alternativeVerificationUsed = false,
        alternativeVerificationReason,
        otpChallengeToken,
        otpCode,
        otpVerified = false,
        legalAcceptance,
        adminUsername,
        adminName,
        adminEmail,
        adminPhone,
        adminPassword
    } = normalizedInput;

    if (!name || !country || !officialEmail || !officialPhone || !adminEmail || !adminPassword) {
        throw new AppError("Institution name, country, official email/phone, and administrator credentials are required", 400, "MISSING_REQUIRED_FIELDS");
    }

    const phoneValidation = validateInternationalPhone(officialPhone);
    if (!phoneValidation.valid) {
        throw new AppError(phoneValidation.reason, 400, "INVALID_OFFICIAL_PHONE");
    }

    const resolvedSector = resolveSectorProfile(organizationCategory || type || gbsSystemCode || "HOSPITAL");

    // Process & encrypt executive biometric verification if submitted or required by flow
    const biometricResult = prepareEncryptedBiometricRecord({
        biometricConsentAccepted,
        faceImageDataUrl,
        faceTemplateHash,
        livenessVerified,
        livenessChecks,
        alternativeVerificationUsed,
        alternativeVerificationReason,
        executiveEmail: representativeEmail || adminEmail,
        executiveName: representativeName || adminName
    });

    if (!biometricResult.valid) {
        throw new AppError(biometricResult.message, 400, biometricResult.code);
    }

    // Duplicate Executive Identity Hash Detection across registered tenants
    if (biometricResult.identityHash) {
        const duplicateBio = await prisma.tenant.findFirst({
            where: {
                executiveBiometricHash: biometricResult.identityHash,
                status: { notIn: ["CANCELLED", "ARCHIVED"] }
            },
            select: { tenantId: true, name: true }
        });
        if (duplicateBio) {
            throw new AppError(
                `Duplicate executive identity detected (matches registered tenant ${duplicateBio.tenantId}). Contact GBS Developer Administration if authorized for multi-institution ownership.`,
                409,
                "DUPLICATE_EXECUTIVE_IDENTITY"
            );
        }
    }

    // Verify OTP if challenge token supplied
    let isOtpVerified = Boolean(otpVerified);
    if (otpChallengeToken) {
        if (otpCode) {
            await verifyOnboardingOtp({ challengeToken: otpChallengeToken, code: otpCode, email: adminEmail });
            isOtpVerified = true;
        } else {
            const existingChallenge = await prisma.systemConfiguration.findUnique({
                where: { configKey: `${OTP_CHALLENGE_KEY_PREFIX}${otpChallengeToken}` }
            });
            if (existingChallenge?.configValue?.verified) {
                isOtpVerified = true;
            }
        }
    }

    const normalizedEmail = officialEmail.trim().toLowerCase();
    const normalizedAdminEmail = adminEmail.trim().toLowerCase();

    // Check email uniqueness
    const existingTenant = await prisma.tenant.findUnique({
        where: { officialEmail: normalizedEmail }
    });
    if (existingTenant) {
        throw new AppError("An institution with this official email already exists", 409, "TENANT_ALREADY_EXISTS");
    }

    const existingAdmin = await prisma.user.findUnique({
        where: { email: normalizedAdminEmail }
    });
    if (existingAdmin) {
        throw new AppError("An account with this administrator email already exists", 409, "ADMIN_EMAIL_ALREADY_EXISTS");
    }

    // Generate unique sequential enterprise identifiers
    const { tenantId, tenantCode, institutionId } = await generateTenantIdentifiers();

    // Hash admin password for automated provisioning upon developer approval
    const hashedPassword = await hashPassword(adminPassword);

    const tenant = await prisma.$transaction(async (tx) => {
        const createdTenant = await tx.tenant.create({
            data: {
                tenantId,
                tenantCode,
                institutionId,
                name: name.trim(),
                type,
                country: country.trim(),
                region: region || null,
                city: city || null,
                address: address || null,
                latitude: latitude ? Number(latitude) : null,
                longitude: longitude ? Number(longitude) : null,
                officialEmail: normalizedEmail,
                officialPhone: officialPhone.trim(),
                website: website || null,
                registrationNumber: registrationNumber || null,
                licenseNumber: licenseNumber || null,
                taxId: taxId || null,
                logoUrl: logoUrl || null,
                status: "PENDING",
                systemLocked: false,
                representativeName: representativeName || adminName || null,
                representativePosition: representativePosition || "Hospital Administrator",
                representativeEmail: representativeEmail || normalizedAdminEmail || null,
                representativePhone: representativePhone || adminPhone || officialPhone.trim() || null,
                gbsSystemCode: gbsSystemCode || resolvedSector.gbsSystemCode,
                organizationCategory: resolvedSector.sectorCode,
                estimatedSize: estimatedSize ? String(estimatedSize) : null,
                sectorProfile: sectorProfile || undefined,
                documentsMetadata: documentsMetadata || undefined,
                executiveCountryOfId: executiveCountryOfId || country.trim(),
                executiveBiometricStatus: biometricResult.status,
                executiveBiometricHash: biometricResult.identityHash,
                executiveBiometricCiphertext: biometricResult.encryptedTemplate,
                executiveBiometricVerifiedAt: biometricResult.verifiedAt,
                biometricConsentAccepted: biometricResult.biometricConsentAccepted,
                otpVerified: isOtpVerified,
                legalAcceptance: legalAcceptance || undefined,
                adminUsername: adminUsername ? String(adminUsername).trim() : null
            }
        });

        // Lookup Administrator role
        const adminRole = await tx.role.findFirst({ where: { name: "ADMINISTRATOR" } });
        if (!adminRole) {
            throw new Error("ADMINISTRATOR role not found");
        }

        // Stage administrator account in pending status
        const [firstName, ...lastNameParts] = (adminName || "Tenant Admin").split(" ");
        await tx.user.create({
            data: {
                firstName: firstName || "Tenant",
                lastName: lastNameParts.join(" ") || "Admin",
                email: normalizedAdminEmail,
                password: hashedPassword,
                roleId: adminRole.id,
                active: false // Inactive until Developer approves the tenant
            }
        });

        // Audit Log
        await tx.auditLog.create({
            data: {
                action: "TENANT_REGISTRATION_SUBMITTED",
                module: "TENANT_MANAGEMENT",
                description: `Institution ${createdTenant.name} (${createdTenant.tenantId}) registered. Awaiting Developer approval.`
            }
        });

        return createdTenant;
    });

    logger.info({
        message: "New tenant registered",
        tenantId: tenant.tenantId,
        tenantCode: tenant.tenantCode,
        name: tenant.name
    });

    return {
        id: tenant.id,
        tenantId: tenant.tenantId,
        tenantCode: tenant.tenantCode,
        institutionId: tenant.institutionId,
        name: tenant.name,
        organizationCategory: tenant.organizationCategory,
        gbsSystemCode: tenant.gbsSystemCode,
        executiveBiometricStatus: tenant.executiveBiometricStatus,
        otpVerified: tenant.otpVerified,
        status: tenant.status,
        systemLocked: tenant.systemLocked,
        message: "Institution registered successfully. Awaiting Lead Developer review and automated provisioning."
    };
}

/**
 * Approve Tenant and run Automated Provisioning.
 * Strictly under Developer Authority!
 */
async function approveAndProvisionTenant(tenantIdentifier, options = {}, developerUserId) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [
                { id: tenantIdentifier },
                { tenantId: tenantIdentifier },
                { tenantCode: tenantIdentifier }
            ]
        },
        include: {
            subscriptions: true
        }
    });

    if (!tenant) {
        throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");
    }

    if (tenant.status === "ACTIVE_TRIAL" || tenant.status === "ACTIVE_PAID") {
        return {
            tenantId: tenant.tenantId,
            status: tenant.status,
            message: "Tenant is already active and provisioned"
        };
    }

    const resolvedPlan = resolveSubscriptionPlan(options.plan || "3_MONTH_TRIAL", {
        days: options.trialDays || options.days,
        packageCode: options.packageCode,
        maxUsersLimit: options.maxUsersLimit,
        authorizedModules: options.authorizedModules
    });
    const trialDays = resolvedPlan.days;
    const isPaidPlan = !resolvedPlan.isTrial;
    const tenantStatus = isPaidPlan ? "ACTIVE_PAID" : "ACTIVE_TRIAL";
    const now = new Date();
    const trialEndDate = new Date(now.getTime() + trialDays * 86400 * 1000);
    const subscriptionId = await generateSubscriptionIdentifier();

    const provisioned = await prisma.$transaction(async (tx) => {
        // 1. Create Hospital Profile
        const hospital = await tx.hospital.create({
            data: {
                name: tenant.name,
                code: tenant.tenantCode,
                registrationNumber: tenant.registrationNumber || `${tenant.tenantCode}-REG`,
                email: tenant.officialEmail,
                phone: tenant.officialPhone,
                website: tenant.website,
                address: tenant.address,
                city: tenant.city,
                country: tenant.country,
                logo: tenant.logoUrl,
                timezone: options.timezone || "UTC",
                active: true
            }
        });

        // 2. Update Tenant with Hospital ID and Active Status
        const updatedTenant = await tx.tenant.update({
            where: { id: tenant.id },
            data: {
                status: tenantStatus,
                systemLocked: false,
                hospitalId: hospital.id
            }
        });

        // 3. Create Subscription Record (Default 3-Month Trial = 90 Days unless paid cycle chosen)
        const subscription = await tx.tenantSubscription.create({
            data: {
                subscriptionId,
                tenantId: tenant.id,
                plan: options.plan ? resolvedPlan.planName : "ENTERPRISE_3M_TRIAL",
                status: tenantStatus,
                trialStartDate: now,
                trialEndDate,
                subscriptionEndDate: isPaidPlan ? trialEndDate : null,
                price: Number(options.price ?? resolvedPlan.defaultPriceGhs ?? 0.0),
                currency: options.currency || "USD",
                billingCycle: resolvedPlan.billingCycle,
                autoRenew: false,
                maxUsersLimit: resolvedPlan.maxUsersLimit,
                authorizedModules: resolvedPlan.authorizedModules
            }
        });

        // 4. Activate staged Administrator account(s)
        const emailsToActivate = [tenant.officialEmail, tenant.representativeEmail]
            .filter(Boolean)
            .map((e) => String(e).trim().toLowerCase());
        if (emailsToActivate.length > 0) {
            await tx.user.updateMany({
                where: {
                    email: { in: emailsToActivate }
                },
                data: { active: true }
            });
        }

        // 5. Create Default Hospital Departments
        const defaultDepartments = [
            { name: "Emergency Care Unit", code: "EMERGENCY" },
            { name: "General Outpatient (OPD)", code: "OPD" },
            { name: "General Surgery & Operating Theatre", code: "SURGERY" },
            { name: "Pharmacy & Formulary", code: "PHARMACY" },
            { name: "Clinical Pathology & Laboratory", code: "LAB" },
            { name: "Radiology & Diagnostic Imaging", code: "RADIOLOGY" },
            { name: "Inpatient Wards & ICU", code: "INPATIENT" },
            { name: "Pediatrics & Child Health", code: "PEDIATRICS" },
            { name: "Obstetrics & Gynecology", code: "OBGYN" }
        ];

        for (const dept of defaultDepartments) {
            await tx.hospitalDepartment.create({
                data: {
                    hospitalId: hospital.id,
                    name: dept.name,
                    code: `${tenant.tenantCode}-${dept.code}`,
                    active: true
                }
            });
        }

        // 6. Record Initial Location Ping if coordinates available
        if (tenant.latitude && tenant.longitude) {
            await tx.tenantLocationPing.create({
                data: {
                    tenantId: tenant.id,
                    latitude: tenant.latitude,
                    longitude: tenant.longitude,
                    status: "ONLINE"
                }
            });
        }

        // 7. Audit Log
        await tx.auditLog.create({
            data: {
                userId: developerUserId || null,
                action: "TENANT_PROVISIONED_BY_DEVELOPER",
                module: "TENANT_MANAGEMENT",
                description: `Developer approved and provisioned institution ${tenant.name} (${tenant.tenantId}) with hospital ID ${hospital.id}`
            }
        });

        return {
            tenant: updatedTenant,
            hospital,
            subscription
        };
    });

    const countdown = calculateCountdown(provisioned.subscription, provisioned.tenant.systemLocked);

    logger.info({
        message: "Tenant provisioned successfully",
        tenantId: provisioned.tenant.tenantId,
        hospitalId: provisioned.hospital.id
    });

    return {
        tenantId: provisioned.tenant.tenantId,
        tenantCode: provisioned.tenant.tenantCode,
        institutionId: provisioned.tenant.institutionId,
        name: provisioned.tenant.name,
        status: provisioned.tenant.status,
        hospital: {
            id: provisioned.hospital.id,
            name: provisioned.hospital.name,
            code: provisioned.hospital.code
        },
        subscription: {
            subscriptionId: provisioned.subscription.subscriptionId,
            plan: provisioned.subscription.plan,
            status: provisioned.subscription.status,
            billingCycle: provisioned.subscription.billingCycle,
            maxUsersLimit: provisioned.subscription.maxUsersLimit,
            trialStartDate: provisioned.subscription.trialStartDate,
            trialEndDate: provisioned.subscription.trialEndDate
        },
        countdown,
        message: "Tenant approved, provisioned, and activated with full enterprise defaults."
    };
}

/**
 * Developer Tenant Registration Console Telemetry
 * All metrics derived directly from PostgreSQL database.
 */
async function getDeveloperConsoleSummary() {
    const totalTenants = await prisma.tenant.count();
    const activeTenants = await prisma.tenant.count({
        where: {
            status: { in: ["ACTIVE_TRIAL", "ACTIVE_PAID"] },
            systemLocked: false
        }
    });
    const trialTenants = await prisma.tenant.count({
        where: { status: "ACTIVE_TRIAL" }
    });
    const paidTenants = await prisma.tenant.count({
        where: { status: "ACTIVE_PAID" }
    });
    const suspendedTenants = await prisma.tenant.count({
        where: { status: "SUSPENDED" }
    });
    const cancelledTenants = await prisma.tenant.count({
        where: { status: "CANCELLED" }
    });
    const lockedTenants = await prisma.tenant.count({
        where: { systemLocked: true }
    });
    const unverifiedTenants = await prisma.tenant.count({
        where: { status: { in: ["PENDING", "VERIFICATION_REQUIRED"] } }
    });

    // Calculate expiring within 7 days
    const sevenDaysFromNow = new Date(Date.now() + 7 * 86400 * 1000);
    const expiringTenants = await prisma.tenantSubscription.count({
        where: {
            status: { in: ["ACTIVE_TRIAL", "ACTIVE_PAID"] },
            trialEndDate: { lte: sevenDaysFromNow, gte: new Date() }
        }
    });

    const expiredTenants = await prisma.tenantSubscription.count({
        where: {
            trialEndDate: { lt: new Date() }
        }
    });

    return {
        totalTenants,
        activeTenants,
        trialTenants,
        paidTenants,
        expiringTenants,
        expiredTenants,
        suspendedTenants,
        cancelledTenants,
        lockedTenants,
        unverifiedTenants
    };
}

/**
 * List all tenants with live countdown telemetry
 */
async function getTenants({ status, search, limit = 50, offset = 0 }) {
    const where = {};
    if (status) where.status = status;
    if (search) {
        where.OR = [
            { name: { contains: search, mode: "insensitive" } },
            { tenantId: { contains: search, mode: "insensitive" } },
            { tenantCode: { contains: search, mode: "insensitive" } },
            { officialEmail: { contains: search, mode: "insensitive" } },
            { officialPhone: { contains: search, mode: "insensitive" } },
            { representativePhone: { contains: search, mode: "insensitive" } },
            { representativeName: { contains: search, mode: "insensitive" } },
            { representativeEmail: { contains: search, mode: "insensitive" } }
        ];
    }

    const [tenants, totalCount] = await Promise.all([
        prisma.tenant.findMany({
            where,
            include: {
                subscriptions: {
                    orderBy: { createdAt: "desc" },
                    take: 1
                },
                hospital: {
                    select: { id: true, name: true, code: true }
                }
            },
            orderBy: { createdAt: "desc" },
            take: Number(limit),
            skip: Number(offset)
        }),
        prisma.tenant.count({ where })
    ]);

    const enriched = tenants.map((t) => {
        const activeSub = t.subscriptions[0] || null;
        const countdown = calculateCountdown(activeSub, t.systemLocked);

        return {
            id: t.id,
            tenantId: t.tenantId,
            tenantCode: t.tenantCode,
            institutionId: t.institutionId,
            name: t.name,
            type: t.type,
            country: t.country,
            city: t.city,
            officialEmail: t.officialEmail,
            officialPhone: t.officialPhone,
            representativeName: t.representativeName,
            representativePhone: t.representativePhone,
            representativeEmail: t.representativeEmail,
            latitude: t.latitude,
            longitude: t.longitude,
            status: t.status,
            systemLocked: t.systemLocked,
            lockReason: t.lockReason,
            hospital: t.hospital,
            subscription: activeSub
                ? {
                    subscriptionId: activeSub.subscriptionId,
                    plan: activeSub.plan,
                    status: activeSub.status,
                    trialEndDate: activeSub.trialEndDate
                }
                : null,
            countdown,
            createdAt: t.createdAt
        };
    });

    return {
        total: totalCount,
        tenants: enriched
    };
}

/**
 * Retrieve single tenant with complete telemetry
 */
async function getTenantById(tenantIdentifier) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [
                { id: tenantIdentifier },
                { tenantId: tenantIdentifier },
                { tenantCode: tenantIdentifier }
            ]
        },
        include: {
            subscriptions: {
                orderBy: { createdAt: "desc" }
            },
            hospital: true,
            locationPings: {
                orderBy: { recordedAt: "desc" },
                take: 1
            }
        }
    });

    if (!tenant) {
        throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");
    }

    const activeSub = tenant.subscriptions[0] || null;
    const countdown = calculateCountdown(activeSub, tenant.systemLocked);

    return {
        ...tenant,
        activeSubscription: activeSub,
        countdown,
        lastLocationPing: tenant.locationPings[0] || null
    };
}

/**
 * Lock tenant system access
 */
async function lockTenant(tenantIdentifier, reason = "Subscription expired or administrative lock", developerUserId) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }]
        }
    });

    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.tenant.update({
            where: { id: tenant.id },
            data: {
                systemLocked: true,
                lockReason: reason,
                lockedAt: new Date()
            }
        });

        await tx.auditLog.create({
            data: {
                userId: developerUserId || null,
                action: "TENANT_SYSTEM_LOCKED",
                module: "TENANT_MANAGEMENT",
                description: `Tenant ${tenant.name} (${tenant.tenantId}) locked. Reason: ${reason}`
            }
        });

        return res;
    });

    return {
        tenantId: updated.tenantId,
        systemLocked: updated.systemLocked,
        lockReason: updated.lockReason,
        message: "Tenant system successfully locked"
    };
}

/**
 * Unlock tenant system access
 */
async function unlockTenant(tenantIdentifier, developerUserId) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }]
        }
    });

    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.tenant.update({
            where: { id: tenant.id },
            data: {
                systemLocked: false,
                lockReason: null,
                lockedAt: null
            }
        });

        await tx.auditLog.create({
            data: {
                userId: developerUserId || null,
                action: "TENANT_SYSTEM_UNLOCKED",
                module: "TENANT_MANAGEMENT",
                description: `Tenant ${tenant.name} (${tenant.tenantId}) unlocked by Developer.`
            }
        });

        return res;
    });

    return {
        tenantId: updated.tenantId,
        systemLocked: updated.systemLocked,
        message: "Tenant system access successfully restored"
    };
}

/**
 * Extend trial or paid subscription
 */
async function extendSubscription(tenantIdentifier, { days, plan = "4_MONTHS", packageCode, maxUsersLimit, authorizedModules }, developerUserId) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }]
        },
        include: {
            subscriptions: {
                orderBy: { createdAt: "desc" },
                take: 1
            }
        }
    });

    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    const resolvedPlan = resolveSubscriptionPlan(plan, {
        days,
        packageCode,
        maxUsersLimit,
        authorizedModules
    });
    const resolvedDays = resolvedPlan.days;
    const isLifetime = resolvedPlan.isLifetime;
    const isTrial = resolvedPlan.isTrial;
    const resolvedStatus = isTrial ? "ACTIVE_TRIAL" : "ACTIVE_PAID";
    const resolvedPlanName = resolvedPlan.planName;

    const activeSub = tenant.subscriptions[0];
    const now = new Date();
    const currentExpiry = activeSub ? new Date(activeSub.trialEndDate).getTime() : now.getTime();
    const baseDate = Math.max(now.getTime(), currentExpiry);
    const newExpiry = new Date(baseDate + resolvedDays * 86400 * 1000);

    const updated = await prisma.$transaction(async (tx) => {
        let sub;
        if (activeSub) {
            sub = await tx.tenantSubscription.update({
                where: { id: activeSub.id },
                data: {
                    trialEndDate: newExpiry,
                    subscriptionStartDate: isTrial ? activeSub.subscriptionStartDate : (activeSub.subscriptionStartDate || now),
                    subscriptionEndDate: isTrial ? null : newExpiry,
                    status: resolvedStatus,
                    plan: resolvedPlanName,
                    billingCycle: resolvedPlan.billingCycle,
                    maxUsersLimit: resolvedPlan.maxUsersLimit,
                    authorizedModules: resolvedPlan.authorizedModules
                }
            });
        } else {
            const subscriptionId = await generateSubscriptionIdentifier();
            sub = await tx.tenantSubscription.create({
                data: {
                    subscriptionId,
                    tenantId: tenant.id,
                    plan: resolvedPlanName,
                    status: resolvedStatus,
                    trialStartDate: now,
                    trialEndDate: newExpiry,
                    subscriptionStartDate: isTrial ? null : now,
                    subscriptionEndDate: isTrial ? null : newExpiry,
                    billingCycle: resolvedPlan.billingCycle,
                    maxUsersLimit: resolvedPlan.maxUsersLimit,
                    authorizedModules: resolvedPlan.authorizedModules
                }
            });
        }

        await tx.tenant.update({
            where: { id: tenant.id },
            data: {
                systemLocked: false,
                lockReason: null,
                lockedAt: null,
                status: resolvedStatus
            }
        });

        await tx.auditLog.create({
            data: {
                userId: developerUserId || null,
                action: "TENANT_SUBSCRIPTION_EXTENDED",
                module: "TENANT_MANAGEMENT",
                description: `Extended subscription (${resolvedPlanName}, ${resolvedDays} days) for tenant ${tenant.tenantId}. New expiry: ${newExpiry.toISOString()}`
            }
        });

        return sub;
    });

    return {
        tenantId: tenant.tenantId,
        subscriptionId: updated.subscriptionId,
        plan: updated.plan,
        billingCycle: updated.billingCycle,
        status: updated.status,
        maxUsersLimit: updated.maxUsersLimit,
        newExpiry: updated.trialEndDate,
        message: isLifetime
            ? "Lifetime subscription activated permanently."
            : `Subscription successfully extended by ${resolvedDays} days.`
    };
}

/**
 * Live Facility GPS Tracking
 * Exclusively visible to Developer!
 */
async function getLiveTenantLocations() {
    const tenants = await prisma.tenant.findMany({
        where: {
            status: { not: "ARCHIVED" }
        },
        select: {
            id: true,
            tenantId: true,
            tenantCode: true,
            name: true,
            type: true,
            country: true,
            city: true,
            officialEmail: true,
            officialPhone: true,
            representativeName: true,
            representativePhone: true,
            latitude: true,
            longitude: true,
            status: true,
            systemLocked: true,
            locationPings: {
                orderBy: { recordedAt: "desc" },
                take: 1
            },
            subscriptions: {
                orderBy: { createdAt: "desc" },
                take: 1
            }
        }
    });

    return tenants.map((t) => {
        const lastPing = t.locationPings[0] || null;
        const sub = t.subscriptions[0] || null;
        const countdown = calculateCountdown(sub, t.systemLocked);

        return {
            tenantId: t.tenantId,
            tenantCode: t.tenantCode,
            name: t.name,
            type: t.type,
            officialEmail: t.officialEmail,
            officialPhone: t.officialPhone,
            adminName: t.representativeName || "Hospital Admin",
            adminPhone: t.representativePhone || t.officialPhone || null,
            location: {
                latitude: lastPing ? lastPing.latitude : t.latitude,
                longitude: lastPing ? lastPing.longitude : t.longitude,
                country: t.country,
                city: t.city
            },
            onlineStatus: lastPing ? lastPing.status : "OFFLINE",
            systemLocked: t.systemLocked,
            subscriptionStatus: t.status,
            warningTier: countdown.warningTier,
            formattedCountdown: countdown.formattedCountdown
        };
    });
}

/**
 * Record a location ping for a tenant facility
 */
async function recordLocationPing(tenantIdentifier, { latitude, longitude, status = "ONLINE" }) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }]
        }
    });

    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    const ping = await prisma.tenantLocationPing.create({
        data: {
            tenantId: tenant.id,
            latitude: Number(latitude),
            longitude: Number(longitude),
            status
        }
    });

    return {
        id: ping.id,
        tenantId: tenant.tenantId,
        latitude: ping.latitude,
        longitude: ping.longitude,
        status: ping.status,
        recordedAt: ping.recordedAt
    };
}

/**
 * Developer messaging to tenant or broadcast to all tenants
 */
async function sendMessageToTenant({ tenantIdentifier, title, message, priority = "NORMAL" }, developerUserId) {
    if (!title || !message) {
        throw new AppError("Title and message are required", 400, "MISSING_MESSAGE_CONTENT");
    }

    let tenantDbId = null;
    let targetDesc = "ALL_TENANTS (Broadcast)";

    if (tenantIdentifier) {
        const tenant = await prisma.tenant.findFirst({
            where: {
                OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }]
            }
        });
        if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");
        tenantDbId = tenant.id;
        targetDesc = `${tenant.name} (${tenant.tenantId})`;
    }

    const msg = await prisma.tenantMessage.create({
        data: {
            tenantId: tenantDbId,
            senderId: developerUserId,
            senderRole: "DEVELOPER",
            title: title.trim(),
            message: message.trim(),
            priority
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: developerUserId,
            action: "DEVELOPER_TENANT_MESSAGE_SENT",
            module: "TENANT_MANAGEMENT",
            description: `Developer sent message "${title}" to ${targetDesc}`
        }
    });

    return {
        id: msg.id,
        target: targetDesc,
        title: msg.title,
        content: msg.message,
        priority: msg.priority,
        createdAt: msg.createdAt,
        message: "Message successfully transmitted to tenant console."
    };
}

/**
 * Retrieve messages for a tenant
 */
async function getTenantMessages(tenantIdentifier) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }]
        }
    });

    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    const messages = await prisma.tenantMessage.findMany({
        where: {
            OR: [
                { tenantId: tenant.id },
                { tenantId: null } // Broadcasts
            ]
        },
        orderBy: { createdAt: "desc" }
    });

    return messages;
}

/**
 * Initiate Video Call Session between Developer and Tenant Admin
 */
async function initiateVideoCall(arg1, arg2, arg3) {
    let tenantIdentifier;
    let channelName;
    let developerUserId;

    if (typeof arg1 === "object" && arg1 !== null) {
        tenantIdentifier = arg1.tenantIdentifier || arg1.tenantId;
        channelName = arg1.channelName;
        developerUserId = arg2;
    } else {
        tenantIdentifier = arg1;
        developerUserId = arg2;
        channelName = arg3;
    }

    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }]
        }
    });

    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    const channel = channelName || `call-${tenant.tenantId}-${Date.now()}`;

    const session = await prisma.videoCallSession.upsert({
        where: { channelName: channel },
        update: {
            status: "INITIATED",
            startedAt: new Date()
        },
        create: {
            channelName: channel,
            tenantId: tenant.id,
            developerUserId,
            status: "INITIATED"
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: developerUserId,
            action: "DEVELOPER_VIDEO_CALL_INITIATED",
            module: "TENANT_MANAGEMENT",
            description: `Developer initiated video call channel ${channel} with tenant ${tenant.name} (${tenant.tenantId})`
        }
    });

    return {
        id: session.id,
        channelName: session.channelName,
        tenantId: tenant.tenantId,
        status: session.status,
        startedAt: session.startedAt,
        message: "Video call session initialized. WebRTC signaling ready."
    };
}

/**
 * Update Tenant Lifecycle Status (Reject, Request Verification, Activate, Suspend, Archive, Restore)
 * Strictly under Developer Authority
 */
async function updateTenantLifecycleStatus(tenantIdentifier, { action, reason }, developerUserId) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [
                { id: tenantIdentifier },
                { tenantId: tenantIdentifier },
                { tenantCode: tenantIdentifier }
            ]
        }
    });

    if (!tenant) {
        throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");
    }

    const actionMap = {
        REJECT: { status: "CANCELLED", systemLocked: true, auditAction: "TENANT_REGISTRATION_REJECTED" },
        REQUEST_VERIFICATION: { status: "VERIFICATION_REQUIRED", systemLocked: false, auditAction: "TENANT_VERIFICATION_REQUESTED" },
        ACTIVATE: { status: "ACTIVE_PAID", systemLocked: false, auditAction: "TENANT_ACCOUNT_ACTIVATED" },
        SUSPEND: { status: "SUSPENDED", systemLocked: true, auditAction: "TENANT_ACCOUNT_SUSPENDED" },
        TERMINATE: { status: "TERMINATED", systemLocked: true, auditAction: "TENANT_ACCOUNT_TERMINATED" },
        ARCHIVE: { status: "ARCHIVED", systemLocked: true, auditAction: "TENANT_ACCOUNT_ARCHIVED" },
        RESTORE: { status: "ACTIVE_TRIAL", systemLocked: false, auditAction: "TENANT_ACCOUNT_RESTORED" },
        REACTIVATE: { status: "ACTIVE_PAID", systemLocked: false, auditAction: "TENANT_ACCOUNT_REACTIVATED" }
    };

    const normalizedAction = String(action || "").toUpperCase();
    const spec = actionMap[normalizedAction];
    if (!spec) {
        throw new AppError(`Unsupported tenant lifecycle action: ${action}`, 400, "INVALID_LIFECYCLE_ACTION");
    }

    const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.tenant.update({
            where: { id: tenant.id },
            data: {
                status: spec.status,
                systemLocked: spec.systemLocked,
                lockReason: spec.systemLocked ? (reason || `Developer lifecycle action: ${normalizedAction}`) : null,
                lockedAt: spec.systemLocked ? new Date() : null
            }
        });

        await tx.auditLog.create({
            data: {
                userId: developerUserId || null,
                action: spec.auditAction,
                module: "TENANT_MANAGEMENT",
                description: `Developer executed ${normalizedAction} on tenant ${tenant.name} (${tenant.tenantId}). ${reason ? `Notes: ${reason}` : ""}`
            }
        });

        return res;
    });

    return {
        id: updated.id,
        tenantId: updated.tenantId,
        name: updated.name,
        status: updated.status,
        systemLocked: updated.systemLocked,
        lockReason: updated.lockReason,
        message: `Tenant ${updated.tenantId} status updated to ${updated.status}.`
    };
}

/**
 * Verify Tenant Email & Phone Onboarding Stage
 * Strictly under Developer Authority
 */
async function verifyTenantContact(tenantIdentifier, { emailVerified = true, phoneVerified = true, notes } = {}, developerUserId) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }, { tenantCode: tenantIdentifier }]
        }
    });
    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    const bothVerified = Boolean(emailVerified) && Boolean(phoneVerified);
    const nextStatus =
        tenant.status === "PENDING" || tenant.status === "VERIFICATION_REQUIRED"
            ? (bothVerified ? "APPROVED" : "VERIFICATION_REQUIRED")
            : tenant.status;

    const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.tenant.update({
            where: { id: tenant.id },
            data: { status: nextStatus }
        });

        await tx.auditLog.create({
            data: {
                userId: developerUserId || null,
                role: "DEVELOPER",
                action: "TENANT_CONTACT_VERIFIED",
                module: "TENANT_MANAGEMENT",
                description: `Verified contact for ${tenant.name} (${tenant.tenantId}): emailVerified=${Boolean(emailVerified)}, phoneVerified=${Boolean(phoneVerified)}. ${notes || ""}`.trim()
            }
        });

        return res;
    });

    return {
        id: updated.id,
        tenantId: updated.tenantId,
        name: updated.name,
        emailVerified: Boolean(emailVerified),
        phoneVerified: Boolean(phoneVerified),
        status: updated.status,
        message: bothVerified
            ? `Email & phone verified for ${updated.name}. Ready for provisioning.`
            : `Partial contact verification recorded for ${updated.name}.`
    };
}

/**
 * Reset Tenant Institutional Administrator Password & Sessions
 * Strictly under Developer Authority
 */
async function resetTenantAdministrator(tenantIdentifier, { newPassword } = {}, developerUserId) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }, { tenantCode: tenantIdentifier }]
        }
    });
    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    const candidateEmails = [tenant.representativeEmail, tenant.officialEmail]
        .filter(Boolean)
        .map((e) => String(e).trim().toLowerCase());

    const adminUser = await prisma.user.findFirst({
        where: {
            email: { in: candidateEmails },
            role: { name: "ADMINISTRATOR" }
        },
        include: { role: true }
    });

    if (!adminUser) {
        throw new AppError("No institutional Administrator account linked to this tenant", 404, "TENANT_ADMIN_NOT_FOUND");
    }

    const crypto = require("crypto");
    const generatedTempPassword = newPassword && String(newPassword).trim().length >= 8
        ? String(newPassword).trim()
        : `GbsAdmin#${crypto.randomBytes(4).toString("hex")}!`;

    const hashedPassword = await hashPassword(generatedTempPassword);

    await prisma.$transaction(async (tx) => {
        await tx.user.update({
            where: { id: adminUser.id },
            data: { password: hashedPassword }
        });

        await tx.session.deleteMany({
            where: { userId: adminUser.id }
        });

        await tx.auditLog.create({
            data: {
                userId: developerUserId || null,
                role: "DEVELOPER",
                action: "TENANT_ADMIN_RESET_BY_DEVELOPER",
                module: "TENANT_MANAGEMENT",
                description: `Developer reset Administrator credentials and revoked active sessions for tenant ${tenant.tenantId} (${adminUser.email}).`
            }
        });
    });

    return {
        tenantId: tenant.tenantId,
        adminUserId: adminUser.id,
        adminEmail: adminUser.email,
        sessionsRevoked: true,
        temporaryPasswordIssued: !newPassword,
        temporaryPassword: newPassword ? undefined : generatedTempPassword,
        message: `Administrator credentials reset and active sessions revoked for ${tenant.name}.`
    };
}

/**
 * Reset Tenant Subscription to a Fresh Cycle
 * Strictly under Developer Authority
 */
async function resetTenantSubscription(tenantIdentifier, { plan = "3_MONTH_TRIAL", days = 90, price = 0, currency = "USD" } = {}, developerUserId) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }, { tenantCode: tenantIdentifier }]
        },
        include: {
            subscriptions: { orderBy: { createdAt: "desc" }, take: 1 }
        }
    });
    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    const resolvedDays = Math.max(1, Number(days || 30));
    const planUpper = String(plan || "ENTERPRISE_TRIAL").toUpperCase();
    const isTrial = planUpper.includes("TRIAL");
    const nextStatus = isTrial ? "ACTIVE_TRIAL" : "ACTIVE_PAID";
    const now = new Date();
    const freshEndDate = new Date(now.getTime() + resolvedDays * 86400 * 1000);
    const activeSub = tenant.subscriptions[0];

    const updatedSub = await prisma.$transaction(async (tx) => {
        let sub;
        if (activeSub) {
            sub = await tx.tenantSubscription.update({
                where: { id: activeSub.id },
                data: {
                    plan: planUpper,
                    status: nextStatus,
                    trialStartDate: now,
                    trialEndDate: freshEndDate,
                    subscriptionStartDate: isTrial ? null : now,
                    subscriptionEndDate: isTrial ? null : freshEndDate,
                    gracePeriodEndDate: null,
                    price: Number(price || 0),
                    currency: currency || activeSub.currency || "USD"
                }
            });
        } else {
            const subscriptionId = await generateSubscriptionIdentifier();
            sub = await tx.tenantSubscription.create({
                data: {
                    subscriptionId,
                    tenantId: tenant.id,
                    plan: planUpper,
                    status: nextStatus,
                    trialStartDate: now,
                    trialEndDate: freshEndDate,
                    subscriptionStartDate: isTrial ? null : now,
                    subscriptionEndDate: isTrial ? null : freshEndDate,
                    price: Number(price || 0),
                    currency: currency || "USD"
                }
            });
        }

        await tx.tenant.update({
            where: { id: tenant.id },
            data: {
                status: nextStatus,
                systemLocked: false,
                lockReason: null,
                lockedAt: null
            }
        });

        await tx.auditLog.create({
            data: {
                userId: developerUserId || null,
                role: "DEVELOPER",
                action: "TENANT_SUBSCRIPTION_RESET",
                module: "TENANT_MANAGEMENT",
                description: `Developer reset subscription for ${tenant.tenantId} to fresh ${planUpper} (${resolvedDays} days, ends ${freshEndDate.toISOString()}).`
            }
        });

        return sub;
    });

    const countdown = calculateCountdown(updatedSub, false);

    return {
        tenantId: tenant.tenantId,
        subscriptionId: updatedSub.subscriptionId,
        plan: updatedSub.plan,
        status: updatedSub.status,
        trialStartDate: updatedSub.trialStartDate,
        trialEndDate: updatedSub.trialEndDate,
        countdown,
        message: `Subscription reset cleanly to ${updatedSub.plan} (${resolvedDays} days).`
    };
}

/**
 * View Live Tenant Usage, Storage & Health Telemetry
 * Strictly under Developer Authority
 */
async function getTenantUsageAndStorage(tenantIdentifier) {
    const tenant = await prisma.tenant.findFirst({
        where: {
            OR: [{ id: tenantIdentifier }, { tenantId: tenantIdentifier }, { tenantCode: tenantIdentifier }]
        },
        include: {
            hospital: true,
            subscriptions: { orderBy: { createdAt: "desc" }, take: 1 },
            locationPings: { orderBy: { recordedAt: "desc" }, take: 1 }
        }
    });
    if (!tenant) throw new AppError("Tenant not found", 404, "TENANT_NOT_FOUND");

    let patientsCount = 0;
    let encountersCount = 0;
    let invoicesCount = 0;
    let departmentsCount = 0;
    let pharmacyItemsCount = 0;

    if (tenant.hospitalId) {
        const [pCnt, eCnt, iCnt, dCnt, phCnt] = await Promise.all([
            prisma.patient.count({ where: { hospitalId: tenant.hospitalId } }),
            prisma.patientEncounter.count({ where: { hospitalId: tenant.hospitalId } }),
            prisma.patientBill.count({ where: { encounter: { hospitalId: tenant.hospitalId } } }),
            prisma.hospitalDepartment.count({ where: { hospitalId: tenant.hospitalId } }),
            prisma.pharmacyItem.count({ where: { hospitalId: tenant.hospitalId } })
        ]);
        patientsCount = pCnt;
        encountersCount = eCnt;
        invoicesCount = iCnt;
        departmentsCount = dCnt;
        pharmacyItemsCount = phCnt;
    }

    const totalOperationalRecords = patientsCount + encountersCount + invoicesCount + departmentsCount + pharmacyItemsCount;
    const estimatedStorageKb = Math.max(4, Math.round(totalOperationalRecords * 2.4 + 16));
    const lastPing = tenant.locationPings[0] || null;
    const activeSub = tenant.subscriptions[0] || null;

    return {
        tenantId: tenant.tenantId,
        tenantCode: tenant.tenantCode,
        name: tenant.name,
        status: tenant.status,
        systemLocked: tenant.systemLocked,
        hospitalLinked: Boolean(tenant.hospitalId),
        usage: {
            patientsCount,
            encountersCount,
            invoicesCount,
            departmentsCount,
            pharmacyItemsCount,
            totalOperationalRecords,
            estimatedStorageKb,
            estimatedStorageMb: Number((estimatedStorageKb / 1024).toFixed(3))
        },
        healthStatus: tenant.systemLocked
            ? "LOCKED"
            : ["ACTIVE_TRIAL", "ACTIVE_PAID"].includes(tenant.status)
                ? "HEALTHY"
                : "ATTENTION_REQUIRED",
        lastPingAt: lastPing ? lastPing.recordedAt : null,
        countdown: calculateCountdown(activeSub, tenant.systemLocked),
        measuredAt: new Date().toISOString()
    };
}

/**
 * Enterprise Tenant Analytics Center
 * Live PostgreSQL aggregations: registrations, monthly trends, revenue by tenant & plan, growth, retention & churn
 * Strictly under Developer Authority
 */
async function getTenantAnalyticsCenter() {
    const [tenants, subscriptions] = await Promise.all([
        prisma.tenant.findMany({
            include: {
                subscriptions: { orderBy: { createdAt: "desc" } }
            },
            orderBy: { createdAt: "asc" }
        }),
        prisma.tenantSubscription.findMany({
            include: {
                tenant: { select: { tenantId: true, name: true, status: true } }
            }
        })
    ]);

    const now = new Date();
    const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    let activeTenants = 0;
    let trialTenants = 0;
    let paidTenants = 0;
    let expiredTenants = 0;
    let suspendedTenants = 0;
    let cancelledTenants = 0;
    let archivedTenants = 0;
    let newTenantsThisMonth = 0;
    let newTenantsPrevMonth = 0;

    const monthlyMap = {};
    for (let m = 5; m >= 0; m--) {
        const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        monthlyMap[key] = 0;
    }

    for (const t of tenants) {
        if (["ACTIVE_TRIAL", "ACTIVE_PAID"].includes(t.status) && !t.systemLocked) activeTenants++;
        if (t.status === "ACTIVE_TRIAL") trialTenants++;
        if (t.status === "ACTIVE_PAID") paidTenants++;
        if (t.status === "TRIAL_EXPIRED") expiredTenants++;
        if (t.status === "SUSPENDED") suspendedTenants++;
        if (t.status === "CANCELLED") cancelledTenants++;
        if (t.status === "ARCHIVED") archivedTenants++;

        const created = new Date(t.createdAt);
        if (created >= startOfThisMonth) newTenantsThisMonth++;
        else if (created >= startOfPrevMonth && created < startOfThisMonth) newTenantsPrevMonth++;

        const ym = `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, "0")}`;
        if (Object.prototype.hasOwnProperty.call(monthlyMap, ym)) {
            monthlyMap[ym] += 1;
        }
    }

    const revenueByPlanMap = {};
    const revenueByTenantMap = {};
    let totalSubscriptionRevenue = 0;

    for (const sub of subscriptions) {
        const amount = Number(sub.price || 0);
        totalSubscriptionRevenue += amount;

        const planKey = sub.plan || "UNSPECIFIED";
        if (!revenueByPlanMap[planKey]) {
            revenueByPlanMap[planKey] = { plan: planKey, subscriptionsCount: 0, revenue: 0 };
        }
        revenueByPlanMap[planKey].subscriptionsCount += 1;
        revenueByPlanMap[planKey].revenue = Number((revenueByPlanMap[planKey].revenue + amount).toFixed(2));

        const tKey = sub.tenant?.tenantId || sub.tenantId;
        if (!revenueByTenantMap[tKey]) {
            revenueByTenantMap[tKey] = {
                tenantId: tKey,
                tenantName: sub.tenant?.name || tKey,
                status: sub.tenant?.status || sub.status,
                revenue: 0,
                currency: sub.currency || "USD"
            };
        }
        revenueByTenantMap[tKey].revenue = Number((revenueByTenantMap[tKey].revenue + amount).toFixed(2));
    }

    const totalTenants = tenants.length;
    const churnedCount = cancelledTenants + archivedTenants + suspendedTenants;
    const tenantChurnRatePct = totalTenants > 0 ? Number(((churnedCount / totalTenants) * 100).toFixed(1)) : 0;
    const tenantRetentionRatePct = totalTenants > 0 ? Number((100 - tenantChurnRatePct).toFixed(1)) : 100;
    const tenantGrowthRatePct =
        newTenantsPrevMonth > 0
            ? Number((((newTenantsThisMonth - newTenantsPrevMonth) / newTenantsPrevMonth) * 100).toFixed(1))
            : newTenantsThisMonth > 0
                ? 100
                : 0;

    return {
        summary: {
            totalTenants,
            newTenantsThisMonth,
            activeTenants,
            trialTenants,
            paidTenants,
            expiredTenants,
            suspendedTenants,
            cancelledTenants,
            archivedTenants,
            totalSubscriptionRevenue: Number(totalSubscriptionRevenue.toFixed(2)),
            tenantGrowthRatePct,
            tenantRetentionRatePct,
            tenantChurnRatePct
        },
        monthlyRegistrations: Object.entries(monthlyMap).map(([month, count]) => ({ month, count })),
        revenueByPlan: Object.values(revenueByPlanMap),
        revenueByTenant: Object.values(revenueByTenantMap).sort((a, b) => b.revenue - a.revenue),
        generatedAt: now.toISOString()
    };
}

module.exports = {
    getOnboardingCatalogue,
    sendOnboardingOtp,
    verifyOnboardingOtp,
    registerTenant,
    approveAndProvisionTenant,
    getDeveloperConsoleSummary,
    getTenants,
    getTenantById,
    lockTenant,
    unlockTenant,
    extendSubscription,
    getLiveTenantLocations,
    recordLocationPing,
    sendMessageToTenant,
    getTenantMessages,
    initiateVideoCall,
    updateTenantLifecycleStatus,
    verifyTenantContact,
    resetTenantAdministrator,
    resetTenantSubscription,
    getTenantUsageAndStorage,
    getTenantAnalyticsCenter
};
