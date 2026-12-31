"use strict";

/*
================================================================================
PHASE 59: FOLDER 9 — INTERNATIONAL FOREIGN EXCHANGE (FX) CURRENCY CONVERSION
& 50-COUNTRY CURRENCY COVERAGE VERIFICATION
================================================================================
*/

const request = require("supertest");
const app = require("../src/app");
const { SUPPORTED_COUNTRIES } = require("../src/modules/international/international.catalog");
const { USD_EXCHANGE_RATES } = require("../src/modules/international/exchange-rates.catalog");

describe("Phase 59: Folder 9 International Currency FX & 50-Country Support", () => {
    test("1. All 50 supported international countries have a valid live FX rate relative to USD", () => {
        expect(SUPPORTED_COUNTRIES.length).toBe(50);
        for (const country of SUPPORTED_COUNTRIES) {
            const rate = Number(USD_EXCHANGE_RATES[country.currencyCode]);
            expect(rate).toBeGreaterThan(0);
        }
    });

    test("2. GET /api/v1/international/exchange-rates returns complete base matrix for USD and GHS", async () => {
        const usdRes = await request(app).get("/api/v1/international/exchange-rates?base=USD");
        expect(usdRes.statusCode).toBe(200);
        expect(usdRes.body.data.baseCurrency).toBe("USD");
        expect(usdRes.body.data.rates.USD).toBe(1);
        expect(usdRes.body.data.rates.GHS).toBeGreaterThan(1);

        const ghsRes = await request(app).get("/api/v1/international/exchange-rates?base=GHS");
        expect(ghsRes.statusCode).toBe(200);
        expect(ghsRes.body.data.baseCurrency).toBe("GHS");
        expect(ghsRes.body.data.rates.GHS).toBe(1);
        expect(ghsRes.body.data.rates.USD).toBeLessThan(1);
    });

    test("3. GET /api/v1/international/convert converts amounts accurately and rejects invalid inputs", async () => {
        const res = await request(app).get("/api/v1/international/convert?amount=152&from=GHS&to=USD");
        expect(res.statusCode).toBe(200);
        expect(res.body.data.fromCurrency).toBe("GHS");
        expect(res.body.data.toCurrency).toBe("USD");
        expect(res.body.data.convertedAmount).toBe(10);

        const crossRes = await request(app).get("/api/v1/international/convert?amount=100&from=USD&to=EUR");
        expect(crossRes.statusCode).toBe(200);
        expect(crossRes.body.data.convertedAmount).toBe(92);

        const sameRes = await request(app).get("/api/v1/international/convert?amount=450.5&from=GBP&to=GBP");
        expect(sameRes.statusCode).toBe(200);
        expect(sameRes.body.data.exchangeRate).toBe(1);
        expect(sameRes.body.data.convertedAmount).toBe(450.5);

        const badRes = await request(app).get("/api/v1/international/convert?amount=100&from=GHS&to=XYZ");
        expect(badRes.statusCode).toBe(400);
        expect(badRes.body.code).toBe("CURRENCY_CONVERSION_FAILED");
    });
});
