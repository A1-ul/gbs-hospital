"use strict";

/*
====================================================
PHASE 51 VERIFICATION:
PHASE 1 — STRICT RBAC TENANT_MANAGE SEPARATION,
DUPLICATE CLEANUP, AI ENGINEERING RULES & BUILD MEMORY
CommonJS Only
====================================================
*/

const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const { ROLE_PERMISSIONS_MAP, ALL_PERMISSIONS } = require("../src/core/security/permissions");

const prisma = new PrismaClient();
const repoRoot = path.resolve(__dirname, "../..");

describe("Phase 51 — Strict RBAC TENANT_MANAGE Separation & Architecture Hygiene", () => {
    afterAll(async () => {
        await prisma.$disconnect();
    });

    test("1. ROLE_PERMISSIONS_MAP strictly excludes DEVELOPER_ACCESS, REMOTE_CONTROL, and TENANT_MANAGE from ADMINISTRATOR", () => {
        expect(ROLE_PERMISSIONS_MAP.DEVELOPER).toEqual(ALL_PERMISSIONS);
        expect(ROLE_PERMISSIONS_MAP.DEVELOPER).toContain("TENANT_MANAGE");
        expect(ROLE_PERMISSIONS_MAP.DEVELOPER).toContain("DEVELOPER_ACCESS");
        expect(ROLE_PERMISSIONS_MAP.DEVELOPER).toContain("REMOTE_CONTROL");

        expect(ROLE_PERMISSIONS_MAP.ADMINISTRATOR).not.toContain("DEVELOPER_ACCESS");
        expect(ROLE_PERMISSIONS_MAP.ADMINISTRATOR).not.toContain("REMOTE_CONTROL");
        expect(ROLE_PERMISSIONS_MAP.ADMINISTRATOR).not.toContain("TENANT_MANAGE");

        for (const [roleName, perms] of Object.entries(ROLE_PERMISSIONS_MAP)) {
            if (roleName === "DEVELOPER") continue;
            expect(perms).not.toContain("TENANT_MANAGE");
            expect(perms).not.toContain("DEVELOPER_ACCESS");
            expect(perms).not.toContain("REMOTE_CONTROL");
        }
    });

    test("2. Live PostgreSQL ADMINISTRATOR role has zero TENANT_MANAGE / DEVELOPER_ACCESS / REMOTE_CONTROL permissions", async () => {
        const adminRole = await prisma.role.findUnique({
            where: { name: "ADMINISTRATOR" },
            include: { permissions: true }
        });
        const devRole = await prisma.role.findUnique({
            where: { name: "DEVELOPER" },
            include: { permissions: true }
        });

        expect(adminRole).toBeTruthy();
        expect(devRole).toBeTruthy();

        const adminPermNames = adminRole.permissions.map((p) => p.name);
        const devPermNames = devRole.permissions.map((p) => p.name);

        expect(devPermNames).toContain("TENANT_MANAGE");
        expect(adminPermNames).not.toContain("TENANT_MANAGE");
        expect(adminPermNames).not.toContain("DEVELOPER_ACCESS");
        expect(adminPermNames).not.toContain("REMOTE_CONTROL");
    });

    test("3. Unreferenced duplicate core files removed and authoritative files intact", () => {
        const removedDuplicates = [
            "Backend/src/core/monitoring/database.monitor.js",
            "Backend/src/core/errors/error.handler.js",
            "Backend/src/core/utils/error.handler.js",
            "Backend/src/core/security/auth.middleware.js",
            "Backend/src/modules/hr/routes/hr.routes.js",
            "Backend/src/modules/hr/controllers/hr.controller.js"
        ];
        for (const rel of removedDuplicates) {
            expect(fs.existsSync(path.join(repoRoot, rel))).toBe(false);
        }

        const authoritativeFiles = [
            "Backend/src/core/database/database.monitor.js",
            "Backend/src/core/middleware/error.middleware.js",
            "Backend/src/core/middleware/auth.middleware.js",
            "Backend/src/modules/hr/hr.routes.js",
            "Backend/src/modules/hr/hr.controller.js",
            "AI_ENGINEERING/GBS_PERMANENT_RULES.md"
        ];
        for (const rel of authoritativeFiles) {
            expect(fs.existsSync(path.join(repoRoot, rel))).toBe(true);
        }
    });

    test("4. Central route registry mounts cleanly with zero Backend CommonJS ESM violations", () => {
        const routes = require("../src/routes");
        expect(routes).toBeTruthy();

        const checkDirs = [
            path.join(repoRoot, "Backend/src"),
            path.join(repoRoot, "enterprise-framework")
        ];
        const esmViolations = [];
        const walk = (dir) => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) walk(full);
                else if (entry.name.endsWith(".js")) {
                    const txt = fs.readFileSync(full, "utf8");
                    if (/^\s*(import\s+.+\s+from\s+|export\s+(default|const|function|class|\{))/m.test(txt)) {
                        esmViolations.push(path.relative(repoRoot, full));
                    }
                }
            }
        };
        checkDirs.forEach(walk);
        expect(esmViolations).toEqual([]);
    });
});
