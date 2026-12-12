// Net wage of a regular employee in 2026 (Finančná správa, Sociálna poisťovňa, VšZP; checked 8. 11. 2026).
// Self-contained on purpose so the calculator page script stays inlined.
export const NET_WAGE_2026 = Object.freeze({
  maxSocialBase: 16764,
  social: Object.freeze({ sick: 0.014, oldAge: 0.04, invalidity: 0.03, unemployment: 0.01 }),
  health: 0.05,
  monthlyAllowance: 497.23,
  bands: Object.freeze([[3665.28, 0.19], [5029.10, 0.25], [6250.86, 0.30], [Infinity, 0.35]])
});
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
