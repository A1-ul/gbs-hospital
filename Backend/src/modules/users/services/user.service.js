"use strict";

/*
====================================================
GBS HOSPITAL MANAGEMENT SYSTEM
USER SERVICE - ENTERPRISE PRODUCTION HARDENED
Database-backed User Registry & Role Counts
CommonJS Only
LOCATION: src/modules/users/services/user.service.js
====================================================
*/

const prisma = require("../../../core/database/prisma.client");
const AppError = require("../../../core/errors/app.error");
const logger = require("../../../core/utils/logger");

/**
 * Automatically calculates the actual number of registered users
 * for every configured role directly from the PostgreSQL database.
 * No hardcoded, fake, or sample numbers.
 */
async function getRoleUserCounts() {
    // 1. Fetch all roles defined in database
    const roles = await prisma.role.findMany({
        orderBy: { name: "asc" }
    });

    // 2. Efficient single aggregation query directly from database
    const grouped = await prisma.user.groupBy({
        by: ["roleId", "active"],
        _count: { id: true }
    });

    const counts = roles.map((role) => {
        let active = 0;
        let inactive = 0;
        for (const row of grouped) {
            if (row.roleId === role.id) {
                if (row.active) {
                    active += row._count.id;
                } else {
                    inactive += row._count.id;
                }
            }
        }
        const total = active + inactive;
        return {
            roleId: role.id,
            roleName: role.name,
            description: role.description,
            totalUsers: total,
            activeUsers: active,
            inactiveUsers: inactive,
            status: total > 0 ? "POPULATED" : "EMPTY"
        };
    });

    const totalSystemUsers = counts.reduce((acc, curr) => acc + curr.totalUsers, 0);
    const totalActiveUsers = counts.reduce((acc, curr) => acc + curr.activeUsers, 0);
    const totalPendingUsers = counts.reduce((acc, curr) => acc + curr.inactiveUsers, 0);

    return {
        summary: {
            totalSystemUsers,
            totalActiveUsers,
            totalPendingUsers,
            totalConfiguredRoles: roles.length
        },
        roles: counts
    };
}

/**
 * Fetch database-backed list of users with optional filtering
 * for administrator cross-check and verification.
 */
async function getUsers({ role, active, search, limit = 50, offset = 0 }) {
    const where = {};

    if (role) {
        where.role = { name: role.trim().toUpperCase() };
    }

    if (active !== undefined && active !== null && active !== "") {
        where.active = active === "true" || active === true;
    }

    if (search) {
        const query = search.trim();
        where.OR = [
            { firstName: { contains: query, mode: "insensitive" } },
            { lastName: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } }
        ];
    }

    const [users, totalCount] = await Promise.all([
        prisma.user.findMany({
            where,
            select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                active: true,
                lastLogin: true,
                createdAt: true,
                role: {
                    select: {
                        id: true,
                        name: true
                    }
                }
            },
            orderBy: { createdAt: "desc" },
            take: Number(limit),
            skip: Number(offset)
        }),
        prisma.user.count({ where })
    ]);

    return {
        total: totalCount,
        limit: Number(limit),
        offset: Number(offset),
        users: users.map((u) => ({
            id: u.id,
            name: `${u.firstName} ${u.lastName}`,
            firstName: u.firstName,
            lastName: u.lastName,
            email: u.email,
            role: u.role.name,
            roleId: u.role.id,
            active: u.active,
            status: u.active ? "ACTIVE" : "PENDING_APPROVAL",
            lastLogin: u.lastLogin,
            createdAt: u.createdAt
        }))
    };
}

/**
 * Enforce strict GBS approval authority separation:
 * - Only DEVELOPER may approve or manage institutional ADMINISTRATOR accounts.
 * - Only Hospital ADMINISTRATOR / HOSPITAL_DIRECTOR may approve hospital staff & patient accounts (never DEVELOPER).
 * - DEVELOPER accounts can never be modified through the standard user registry.
 */
function assertApprovalAuthority(targetRoleName, actorRoleName, actionLabel = "approve") {
    const targetRole = String(targetRoleName || "").trim().toUpperCase();
    const actorRole = String(actorRoleName || "").trim().toUpperCase();

    if (targetRole === "DEVELOPER") {
        throw new AppError(
            "Developer accounts cannot be approved or modified through the standard user registry.",
            403,
            "FORBIDDEN_DEVELOPER_ROLE_ACTION"
        );
    }

    if (targetRole === "ADMINISTRATOR") {
        if (actorRole !== "DEVELOPER") {
            throw new AppError(
                `Only the GBS Root Developer is permitted to ${actionLabel} institutional Administrator accounts.`,
                403,
                "DEVELOPER_ONLY_ADMIN_APPROVAL"
            );
        }
        return;
    }

    if (actorRole === "DEVELOPER") {
        throw new AppError(
            `Hospital staff and patient accounts must be managed by the Hospital Administrator, not the Developer.`,
            403,
            "HOSPITAL_ADMIN_ONLY_STAFF_APPROVAL"
        );
    }
}

/**
 * Approve a pending user account.
 */
async function approveUser(userId, adminUserId, actorRole = "ADMINISTRATOR") {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { role: true }
    });

    if (!user) {
        throw new AppError("User not found", 404, "USER_NOT_FOUND");
    }

    assertApprovalAuthority(user.role?.name, actorRole, "approve");

    if (user.active === true) {
        return {
            id: user.id,
            email: user.email,
            active: true,
            message: "User account is already active"
        };
    }

    const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.user.update({
            where: { id: userId },
            data: { active: true },
            include: { role: true }
        });

        await tx.auditLog.create({
            data: {
                userId: adminUserId,
                role: actorRole,
                action: "USER_ACCOUNT_APPROVED",
                module: "USER_MANAGEMENT",
                description: `Approved account ${user.email} with role ${user.role.name} (approvedByRole=${actorRole})`
            }
        });

        return res;
    });

    logger.info({
        message: "User account approved",
        approvedUserId: userId,
        targetRole: user.role.name,
        adminUserId,
        actorRole
    });

    return {
        id: updated.id,
        email: updated.email,
        name: `${updated.firstName} ${updated.lastName}`,
        role: updated.role.name,
        active: updated.active,
        status: "ACTIVE",
        message: "Account approved and activated successfully"
    };
}

/**
 * Toggle user active/inactive status.
 */
async function setUserStatus(userId, active, adminUserId, actorRole = "ADMINISTRATOR") {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { role: true }
    });

    if (!user) {
        throw new AppError("User not found", 404, "USER_NOT_FOUND");
    }

    assertApprovalAuthority(user.role?.name, actorRole, active ? "activate" : "deactivate");

    const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.user.update({
            where: { id: userId },
            data: { active: Boolean(active) },
            include: { role: true }
        });

        await tx.auditLog.create({
            data: {
                userId: adminUserId,
                role: actorRole,
                action: active ? "USER_ACCOUNT_ACTIVATED" : "USER_ACCOUNT_DEACTIVATED",
                module: "USER_MANAGEMENT",
                description: `Set active=${Boolean(active)} for account ${user.email} (Role: ${user.role.name}, actorRole=${actorRole})`
            }
        });

        return res;
    });

    return {
        id: updated.id,
        email: updated.email,
        active: updated.active,
        status: updated.active ? "ACTIVE" : "INACTIVE"
    };
}

/**
 * Returns complete chronological system entries from the institution's
 * day of onboarding through the current date for Admin reference & auditing.
 * Strictly shields Developer-only internal control-center actions from non-Developer roles.
 */
async function getOnboardingEntriesLedger({
    module: moduleFilter,
    action,
    role,
    search,
    fromDate,
    toDate,
    page = 1,
    limit = 50,
    actorRole = "ADMINISTRATOR"
} = {}) {
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
    const safePage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (safePage - 1) * safeLimit;
    const now = new Date();

    const [earliestTenant, earliestHospital, earliestAudit] = await Promise.all([
        prisma.tenant.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true, name: true, tenantId: true } }),
        prisma.hospital.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true, name: true, code: true } }),
        prisma.auditLog.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } })
    ]);

    const onboardingCandidates = [
        earliestTenant?.createdAt,
        earliestHospital?.createdAt,
        earliestAudit?.createdAt
    ].filter(Boolean).map((d) => new Date(d));

    const onboardingDate = onboardingCandidates.length > 0
        ? new Date(Math.min(...onboardingCandidates.map((d) => d.getTime())))
        : now;

    const baseScopeWhere = {};
    if (String(actorRole || "").toUpperCase() !== "DEVELOPER") {
        baseScopeWhere.AND = [
            { NOT: { role: "DEVELOPER" } },
            { NOT: { module: { in: ["DEVELOPER_CONTROL_CENTER", "TENANT_MANAGEMENT", "DEVELOPER_SECURITY"] } } }
        ];
    }

    const where = { ...baseScopeWhere };
    const createdAtRange = {};
    if (fromDate) {
        const parsedFrom = new Date(fromDate);
        if (!Number.isNaN(parsedFrom.getTime())) createdAtRange.gte = parsedFrom;
    } else {
        createdAtRange.gte = onboardingDate;
    }
    if (toDate) {
        const parsedTo = new Date(toDate);
        if (!Number.isNaN(parsedTo.getTime())) {
            parsedTo.setHours(23, 59, 59, 999);
            createdAtRange.lte = parsedTo;
        }
    } else {
        createdAtRange.lte = now;
    }
    where.createdAt = createdAtRange;

    if (moduleFilter && String(moduleFilter).trim() && String(moduleFilter).toUpperCase() !== "ALL") {
        where.module = String(moduleFilter).trim();
    }
    if (action && String(action).trim()) {
        where.action = { contains: String(action).trim(), mode: "insensitive" };
    }
    if (role && String(role).trim() && String(role).toUpperCase() !== "ALL") {
        const targetRole = String(role).trim().toUpperCase();
        if (String(actorRole || "").toUpperCase() === "DEVELOPER" || targetRole !== "DEVELOPER") {
            where.role = targetRole;
        }
    }
    if (search && String(search).trim()) {
        const q = String(search).trim();
        where.OR = [
            { action: { contains: q, mode: "insensitive" } },
            { module: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
            { affectedRecord: { contains: q, mode: "insensitive" } },
            { requestId: { contains: q, mode: "insensitive" } },
            { user: { email: { contains: q, mode: "insensitive" } } },
            { user: { firstName: { contains: q, mode: "insensitive" } } },
            { user: { lastName: { contains: q, mode: "insensitive" } } }
        ];
    }

    const [entries, filteredCount, totalEntriesSinceOnboarding, moduleGroups] = await Promise.all([
        prisma.auditLog.findMany({
            where,
            include: {
                user: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                        role: { select: { name: true } }
                    }
                }
            },
            orderBy: { createdAt: "desc" },
            take: safeLimit,
            skip
        }),
        prisma.auditLog.count({ where }),
        prisma.auditLog.count({ where: baseScopeWhere }),
        prisma.auditLog.groupBy({
            by: ["module"],
            where: baseScopeWhere,
            _count: { id: true },
            orderBy: { _count: { id: "desc" } }
        })
    ]);

    const totalPages = Math.max(Math.ceil(filteredCount / safeLimit), 1);

    return {
        onboardingDate: onboardingDate.toISOString(),
        currentDate: now.toISOString(),
        institutionName: earliestHospital?.name || earliestTenant?.name || "GBS Hospital",
        totalEntriesSinceOnboarding,
        filteredCount,
        pagination: {
            page: safePage,
            limit: safeLimit,
            totalPages,
            hasMore: safePage < totalPages
        },
        moduleBreakdown: moduleGroups.map((g) => ({
            module: g.module,
            count: g._count.id
        })),
        entries: entries.map((e) => ({
            id: e.id,
            createdAt: e.createdAt,
            module: e.module,
            action: e.action,
            description: e.description,
            outcome: e.outcome,
            affectedRecord: e.affectedRecord,
            requestId: e.requestId,
            role: e.role || e.user?.role?.name || "SYSTEM",
            actorName: e.user ? `${e.user.firstName} ${e.user.lastName}`.trim() : "System",
            actorEmail: e.user?.email || null
        }))
    };
}

module.exports = {
    getRoleUserCounts,
    getUsers,
    approveUser,
    setUserStatus,
    getOnboardingEntriesLedger
};
