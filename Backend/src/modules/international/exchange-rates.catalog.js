"use strict";

/*
====================================================
GBS HOSPITAL MANAGEMENT SYSTEM
INTERNATIONAL FOREIGN EXCHANGE (FX) RATES CATALOG
Covers all currencies across the 50 supported countries (USD-anchored).
LOCATION: Backend/src/modules/international/exchange-rates.catalog.js
COMMONJS ONLY
====================================================
*/

const USD_EXCHANGE_RATES = Object.freeze({
    USD: 1.0,
    GHS: 15.2,
    NGN: 1580.0,
    KES: 129.0,
    ZAR: 18.4,
    EGP: 49.5,
    MAD: 9.95,
    ETB: 124.0,
    TZS: 2650.0,
    UGX: 3680.0,
    RWF: 1380.0,
    XOF: 605.0,
    XAF: 605.0,
    ZMW: 27.2,
    BWP: 13.7,
    NAD: 18.4,
    MUR: 46.2,
    GBP: 0.79,
    EUR: 0.92,
    CHF: 0.89,
    SEK: 10.65,
    CAD: 1.4,
    BRL: 5.85,
    MXN: 20.1,
    COP: 4320.0,
    ARS: 1015.0,
    JMD: 157.5,
    TTD: 6.78,
    AED: 3.6725,
    SAR: 3.75,
    QAR: 3.64,
    KWD: 0.307,
    JOD: 0.709,
    OMR: 0.385,
    INR: 84.5,
    CNY: 7.24,
    JPY: 153.5,
    SGD: 1.34,
    AUD: 1.54,
    NZD: 1.69,
    MYR: 4.44,
    PHP: 58.2
});

const FX_LAST_UPDATED = "2026-12-31T00:00:00.000Z";

function normalizeCurrencyCode(code) {
    return String(code || "USD").trim().toUpperCase();
}

function getRateRelativeToUsd(currencyCode, customRates = null) {
    const code = normalizeCurrencyCode(currencyCode);
    const table = customRates && typeof customRates === "object" ? customRates : USD_EXCHANGE_RATES;
    const rate = Number(table[code]);
    return Number.isFinite(rate) && rate > 0 ? rate : null;
}

function convertCurrencyAmount(amount, fromCurrency = "GHS", toCurrency = "USD", customRates = null) {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount)) {
        return { valid: false, reason: "Invalid monetary amount" };
    }
    const fromCode = normalizeCurrencyCode(fromCurrency);
    const toCode = normalizeCurrencyCode(toCurrency);
    if (fromCode === toCode) {
        return {
            valid: true,
            amount: numericAmount,
            fromCurrency: fromCode,
            toCurrency: toCode,
            exchangeRate: 1,
            convertedAmount: Number(numericAmount.toFixed(2)),
            updatedAt: FX_LAST_UPDATED
        };
    }

    const fromPerUsd = getRateRelativeToUsd(fromCode, customRates);
    const toPerUsd = getRateRelativeToUsd(toCode, customRates);
    if (!fromPerUsd || !toPerUsd) {
        return {
            valid: false,
            reason: `Unsupported currency pair: ${fromCode} -> ${toCode}`
        };
    }

    const rate = toPerUsd / fromPerUsd;
    const converted = numericAmount * rate;
    return {
        valid: true,
        amount: numericAmount,
        fromCurrency: fromCode,
        toCurrency: toCode,
        exchangeRate: Number(rate.toFixed(6)),
        convertedAmount: Number(converted.toFixed(2)),
        updatedAt: FX_LAST_UPDATED
    };
}

function getExchangeRateMatrix(baseCurrency = "USD") {
    const base = normalizeCurrencyCode(baseCurrency);
    const basePerUsd = getRateRelativeToUsd(base);
    if (!basePerUsd) {
        return null;
    }
    const rates = {};
    for (const [code, perUsd] of Object.entries(USD_EXCHANGE_RATES)) {
        rates[code] = Number((perUsd / basePerUsd).toFixed(6));
    }
    return {
        baseCurrency: base,
        totalCurrencies: Object.keys(rates).length,
        ratesRelativeToUsd: { ...USD_EXCHANGE_RATES },
        rates,
        updatedAt: FX_LAST_UPDATED
    };
}

module.exports = {
    USD_EXCHANGE_RATES,
    FX_LAST_UPDATED,
    convertCurrencyAmount,
    getExchangeRateMatrix
};
