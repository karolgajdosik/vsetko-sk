// Starobný dôchodok a dôchodkový vek – orientačný výpočet.
// Suma: priemerný osobný mzdový bod (POMB) × obdobie dôchodkového poistenia v rokoch × aktuálna dôchodková hodnota (ADH).
// ADH: 2026 = 19,7633 €, od 1. 1. 2027 = 20,9360 € (zvýšenie podľa priemernej mzdy za 3. štvrťrok, ŠÚ SR 1. 12. 2026).
// Dôchodkový vek podľa ročníka narodenia (Sociálna poisťovňa, tabuľky pre ročníky 1963 – 1968),
// zníženie o 6 mesiacov za každé vychované dieťa, najviac o 18 mesiacov.
export const PENSION = Object.freeze({
  adh: Object.freeze({ 2026: 19.7633, 2027: 20.936 }),
  // Base retirement age in months by year of birth (no children).
  baseAgeMonths: Object.freeze({ 1963: 63 * 12 + 6, 1964: 63 * 12 + 8, 1965: 63 * 12 + 10, 1966: 64 * 12, 1967: 64 * 12 + 1, 1968: 64 * 12 + 2 }),
  childReductionMonths: 6,
  maxReductionMonths: 18
});

const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Retirement age for a given birth date (YYYY-MM-DD) and number of raised children.
 * Returns null for unsupported cohorts: ages for people born after 1968 are not yet set.
 */
export function retirementAge({ birthDate, children = 0 }, p = PENSION) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthDate || ''));
  if (!m || !Number.isInteger(children) || children < 0 || children > 20) return null;
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const base = p.baseAgeMonths[year];
  if (base == null) return { supported: false, year };
  const reduction = Math.min(p.maxReductionMonths, children * p.childReductionMonths);
  const ageMonths = base - reduction;
  const total = year * 12 + (month - 1) + ageMonths;
  const reachYear = Math.floor(total / 12), reachMonth = total % 12 + 1;
  const lastDay = new Date(Date.UTC(reachYear, reachMonth, 0)).getUTCDate();
  const reached = `${reachYear}-${String(reachMonth).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
  return { supported: true, year, ageYears: Math.floor(ageMonths / 12), ageMonths: ageMonths % 12, reductionMonths: reduction, reached };
}

/** Monthly old-age pension in euro, rounded up to the next ten cents as the law does for benefits. */
export function oldAgePension({ pomb, years, days = 0, adh }) {
  if (![pomb, years, days, adh].every(Number.isFinite) || pomb < 0 || pomb > 3 || years < 0 || years > 60 || days < 0 || days > 365 || adh <= 0) return null;
  const period = years + days / 365;
  const raw = pomb * period * adh;
  return { period: Math.round(period * 1000) / 1000, raw: round2(raw), monthly: Math.ceil(Math.round(raw * 1e4) / 1e3) / 10 };
}

/** Rough POMB estimate when the person knows only their average gross wage relative to the national average. */
export function estimatePomb(ownWage, averageWage) {
  if (!Number.isFinite(ownWage) || !Number.isFinite(averageWage) || ownWage < 0 || averageWage <= 0) return null;
  return Math.min(3, Math.round(ownWage / averageWage * 1e4) / 1e4);
}
