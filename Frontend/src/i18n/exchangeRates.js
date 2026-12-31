/**
 * GBS Hospital Management System — International Foreign Exchange (FX) Helper
 * Covers all currencies across the 50 supported international countries.
 * Synchronized live with GET /api/v1/international/exchange-rates
 */

export const DEFAULT_USD_FX_RATES = Object.freeze({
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

export function convertCurrencyAmount(
  amount,
  fromCurrency = 'GHS',
  toCurrency = 'USD',
  ratesRelativeToUsd = DEFAULT_USD_FX_RATES
) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  const from = String(fromCurrency || 'GHS').trim().toUpperCase();
  const to = String(toCurrency || 'USD').trim().toUpperCase();
  if (from === to) return Number(num.toFixed(2));

  const table = ratesRelativeToUsd && typeof ratesRelativeToUsd === 'object'
    ? ratesRelativeToUsd
    : DEFAULT_USD_FX_RATES;
  const fromRate = Number(table[from] || DEFAULT_USD_FX_RATES[from]);
  const toRate = Number(table[to] || DEFAULT_USD_FX_RATES[to]);
  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate <= 0 || toRate <= 0) {
    return Number(num.toFixed(2));
  }
  return Number(((num / fromRate) * toRate).toFixed(2));
}
