// Net wage of a regular employee in 2026 and 2027 (Finančná správa, Sociálna poisťovňa, VšZP; 2026 checked 8. 11. 2026).
// Self-contained on purpose so the calculator page script stays inlined.
export const NET_WAGE_2026 = Object.freeze({
  maxSocialBase: 16764,
  social: Object.freeze({ sick: 0.014, oldAge: 0.04, invalidity: 0.03, unemployment: 0.01 }),
  health: 0.05,
  monthlyAllowance: 497.23,
  bands: Object.freeze([[3665.28, 0.19], [5029.10, 0.25], [6250.86, 0.30], [Infinity, 0.35]])
});
// 2027 (checked 30. 12. 2026): max. base = 11 × average wage 2025 (1 620 €), socpoist.sk/Zmeny2027.
// Allowance and tax bands follow from § 11 and § 15 of Act 595/2003: 21 ×, 154,8 ×, 212,4 × and 264 × the subsistence
// minimum valid on 1 January, 295,22 € (measure 155/2026 Z. z.), divided by 12. Social and health rates do not change.
export const NET_WAGE_2027 = Object.freeze({
  ...NET_WAGE_2026,
  maxSocialBase: 17820,
  monthlyAllowance: 516.64,
  bands: Object.freeze([[3808.34, 0.19], [5225.39, 0.25], [6494.84, 0.30], [Infinity, 0.35]])
});
export const NET_WAGE = Object.freeze({ 2026: NET_WAGE_2026, 2027: NET_WAGE_2027 });
const round = n => Math.round((n + Number.EPSILON) * 100) / 100;
const down = n => Math.floor((n + 1e-9) * 100) / 100;
export function monthlyTax(base, p = NET_WAGE_2026) {
  let rest = Math.max(0, base), lower = 0, total = 0;
  for (const [upper, rate] of p.bands) {
    const slice = Math.min(rest, upper - lower);
    if (slice <= 0) break;
    total += slice * rate;
    rest -= slice;
    lower = upper;
  }
  return round(total);
}
export function netWage({ gross, allowance = true }, p = NET_WAGE_2026) {
  if (!Number.isFinite(gross) || gross < 0 || gross > 100000) return null;
  const base = Math.min(gross, p.maxSocialBase);
  const sick = down(base * p.social.sick), oldAge = down(base * p.social.oldAge);
  const invalidity = down(base * p.social.invalidity), unemployment = down(base * p.social.unemployment);
  const social = round(sick + oldAge + invalidity + unemployment);
  const health = round(gross * p.health);
  const allowanceAmount = allowance ? p.monthlyAllowance : 0;
  const taxBase = Math.max(0, round(gross - social - health - allowanceAmount));
  const tax = monthlyTax(taxBase, p);
  const net = round(gross - social - health - tax);
  return { gross, sick, oldAge, invalidity, unemployment, social, health, allowanceUsed: Math.min(allowanceAmount, Math.max(0, gross - social - health)), taxBase, tax, net };
}
