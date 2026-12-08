// Slovak personal income tax parameters for the 2026 tax year (settled in 2027).
// Sources (checked 8. 12. 2026): Finančná správa SR – sadzby dane FO 2026,
// nezdaniteľná časť na daňovníka 2026 and daňový bonus na vyživované dieťa 2026.
export const TAX_2026 = Object.freeze({
  year: 2026,
  allowanceMax: 5966.73,          // 21 × životné minimum 284,13 €
  allowanceFullUntil: 26083.13,   // 91,8 × životné minimum
  allowanceTaper: 14661.11,       // 51,6 × životné minimum; minus 1/3 of the tax base
  bands: Object.freeze([[43983.32, 0.19], [60349.21, 0.25], [75010.32, 0.30], [Infinity, 0.35]]),
  bonusUnder15: 100,
  bonus15to18: 50,
  bonusReductionThreshold: 27432, // 1,5 × 12 × priemerná mzda 2024 (1 524 €)
  bonusCaps: Object.freeze([0.29, 0.36, 0.43, 0.50, 0.57, 0.64])
});

const cents = n => Math.round((n + Number.EPSILON) * 100) / 100;
const centsDown = n => Math.floor((n + 1e-9) * 100) / 100;
const nonNegative = n => (Number.isFinite(n) && n > 0 ? n : 0);

/** Annual non-taxable allowance for the taxpayer for a given partial tax base. */
export function taxpayerAllowance(taxBase, p = TAX_2026) {
  const base = nonNegative(taxBase);
  const amount = base <= p.allowanceFullUntil ? p.allowanceMax : Math.max(0, p.allowanceTaper - base / 3);
  return cents(Math.min(amount, base));
}

/** Progressive annual income tax, rounded down to cents. */
export function annualIncomeTax(taxable, p = TAX_2026) {
  let rest = nonNegative(taxable), lower = 0, total = 0;
  for (const [upper, rate] of p.bands) {
    const slice = Math.min(rest, upper - lower);
    if (slice <= 0) break;
    total += slice * rate;
    rest -= slice;
    lower = upper;
  }
  return centsDown(total);
}

/**
 * Months of the year with the higher (under 15) and lower (15–18) bonus for a child born on birthDate.
 * The higher amount applies up to and including the month of the 15th birthday,
 * the lower one up to and including the month of the 18th birthday. The bonus starts in the month of birth.
 */
export function bonusMonths(birthDate, year = TAX_2026.year) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthDate || ''));
  if (!m) return null;
  const by = Number(m[1]), bm = Number(m[2]);
  if (bm < 1 || bm > 12) return null;
  const index = (y, mo) => y * 12 + (mo - 1);
  const start = index(by, bm), turns15 = index(by + 15, bm), turns18 = index(by + 18, bm);
  let under15 = 0, from15 = 0;
  for (let mo = 1; mo <= 12; mo++) {
    const i = index(year, mo);
    if (i < start) continue;
    if (i <= turns15) under15++;
    else if (i <= turns18) from15++;
  }
  return { under15, from15 };
}

/** Annual child tax bonus with per-child income reduction and the overall percentage cap. */
export function childBonus(children, taxBase, p = TAX_2026) {
  const base = nonNegative(taxBase);
  const list = (children || []).map(c => ({ under15: Math.min(12, nonNegative(c.under15)), from15: Math.min(12, nonNegative(c.from15)) }))
    .filter(c => c.under15 + c.from15 > 0);
  const reductionPerChild = cents(Math.max(0, base - p.bonusReductionThreshold) / 10);
  let gross = 0, afterReduction = 0;
  for (const c of list) {
    const full = c.under15 * p.bonusUnder15 + c.from15 * p.bonus15to18;
    gross += full;
    afterReduction += Math.max(0, full - reductionPerChild);
  }
  const capRate = list.length ? p.bonusCaps[Math.min(list.length, p.bonusCaps.length) - 1] : 0;
  const cap = cents(base * capRate);
  const total = cents(Math.min(afterReduction, cap));
  return { children: list.length, gross: cents(gross), reductionPerChild, afterReduction: cents(afterReduction), capRate, cap, total };
}

/**
 * Orientative annual settlement for an employee from the figures on the
 * "Potvrdenie o zdaniteľných príjmoch". Positive result = tax to pay, negative = refund.
 */
export function annualSettlement({ income, insurance, advances, bonusPaid = 0, children = [], claimAllowance = true }, p = TAX_2026) {
  const partialBase = cents(Math.max(0, nonNegative(income) - nonNegative(insurance)));
  const allowance = claimAllowance ? taxpayerAllowance(partialBase, p) : 0;
  const taxable = cents(Math.max(0, partialBase - allowance));
  const tax = annualIncomeTax(taxable, p);
  const bonus = childBonus(children, partialBase, p);
  const taxDifference = cents(tax - nonNegative(advances));
  const bonusDifference = cents(bonus.total - nonNegative(bonusPaid));
  const result = cents(taxDifference - bonusDifference);
  return { partialBase, allowance, taxable, tax, advances: cents(nonNegative(advances)), taxDifference, bonus, bonusPaid: cents(nonNegative(bonusPaid)), bonusDifference, result };
}
