"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
PHASE 53 (FOLDER 2 — PHASE 2.2): CROSS-DEVICE INSTALLABLE PWA AUTO-UPGRADE
HTTP HEADERS (/sw.js, /manifest.json, /) & PRODUCTION DATA COMPLIANCE
CommonJS Only
================================================================================
*/

const request = require("supertest");
const app = require("../src/app");

describe("Phase 53 — Folder 2 PWA Auto-Upgrade Headers & Cross-Device Installability", () => {
    test("1. GET /sw.js serves Service Worker with strict no-cache and Service-Worker-Allowed headers", async () => {
        const res = await request(app).get("/sw.js");
        expect(res.statusCode).toBe(200);
        expect(res.headers["cache-control"]).toContain("no-cache");
        expect(res.headers["service-worker-allowed"]).toBe("/");
        expect(res.text).toContain("skipWaiting");
        expect(res.text).toContain("/api/");
    });

    test("2. GET /manifest.json serves valid standalone PWA Web App Manifest with no-cache header", async () => {
        const res = await request(app).get("/manifest.json");
        expect(res.statusCode).toBe(200);
        expect(res.headers["cache-control"]).toContain("no-cache");
        const manifest = JSON.parse(res.text);
        expect(manifest.display).toBe("standalone");
        expect(manifest.start_url).toBe("/");
        expect(manifest.scope).toBe("/");
        expect(Array.isArray(manifest.icons)).toBe(true);
        expect(manifest.icons.length).toBeGreaterThanOrEqual(4);
    });

    test("3. GET / serves index.html with no-cache header and manifest link so installed devices auto-upgrade", async () => {
        const res = await request(app).get("/");
        expect(res.statusCode).toBe(200);
        expect(res.headers["cache-control"]).toContain("no-cache");
        expect(res.text).toContain('rel="manifest"');
        expect(res.text).toContain('href="/manifest.json"');
    });
});
