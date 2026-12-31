// Materské for entitlements arising in 2026 (Sociálna poisťovňa, checked 8. 12. 2026):
// 75 % of the daily assessment base, capped at a daily base of 100,2083 €.
export const MATERNITY_2026 = Object.freeze({ rate: 0.75, maxDailyBase: 100.2083, weeks: Object.freeze({ standard: 34, single: 37, multiple: 43, other: 28 }) });

// Entitlements arising in 2027 (socpoist.sk/Zmeny2027, checked 30. 12. 2026).
export const MATERNITY_2027 = Object.freeze({ ...MATERNITY_2026, maxDailyBase: 106.5206 });
export const MATERNITY = Object.freeze({ 2026: MATERNITY_2026, 2027: MATERNITY_2027 });

// Monthly benefit amounts are rounded up to whole 10 cents, as in the official 2026 maximums.
const tenCentsUp = n => Math.ceil(Math.round(n * 1e6) / 1e5) / 10;

/**
 * Orientative maternity benefit from the average gross monthly wage in the decisive period
 * (as a rule the previous calendar year). Daily base = yearly assessment base / days of the year.
 */
export function maternityBenefit({ monthlyGross, weeks = MATERNITY_2026.weeks.standard, daysInYear = 365 }, p = MATERNITY_2026) {
  if (!Number.isFinite(monthlyGross) || monthlyGross < 0 || !Number.isFinite(weeks) || weeks <= 0) return null;
  const dailyBase = Math.min((monthlyGross * 12) / daysInYear, p.maxDailyBase);
  const daily = dailyBase * p.rate;
  return {
    dailyBase: Math.round(dailyBase * 10000) / 10000,
    capped: (monthlyGross * 12) / daysInYear > p.maxDailyBase,
    daily: Math.round(daily * 1e6) / 1e6,
    month30: tenCentsUp(daily * 30),
    month31: tenCentsUp(daily * 31),
    total: tenCentsUp(daily * weeks * 7)
  };
}
