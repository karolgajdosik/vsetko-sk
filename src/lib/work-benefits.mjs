// Parameters verified 8. 12. 2026 on official pages (see each calculator page for links).
// Self-contained on purpose: client scripts that share a chunk with calculations.mjs stop being inlined.

const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const floor2 = n => Math.floor(Math.round(n * 1e6) / 1e4) / 100;
const trunc4 = n => Math.floor(Math.round(n * 1e8) / 1e4) / 1e4;
const tenCents = n => Math.round(Math.round(n * 1e4) / 1e3) / 10;

/* ---------- Rodičovský príspevok (opatrenia MPSVR 366/2025 a 306/2026 Z. z.) ---------- */
export const PARENTAL = Object.freeze({
  2026: Object.freeze({ lower: 364.80, higher: 500.10 }),
  2027: Object.freeze({ lower: 379.00, higher: 519.60 }),
  multipleIncrease: 0.25
});

export function parentalAllowance({ year = 2026, hadMaternity = false, children = 1, schoolNeglect = false } = {}) {
  const p = PARENTAL[year];
  if (!p || !Number.isInteger(children) || children < 1 || children > 6) return null;
  const base = hadMaternity ? p.higher : p.lower;
  const increase = tenCents(base * PARENTAL.multipleIncrease) * (children - 1);
  let monthly = round2(base + increase);
  if (schoolNeglect) monthly = tenCents(monthly / 2);
  return { base, increase: round2(increase), monthly, yearly: round2(monthly * 12) };
}

/* ---------- PN: náhrada príjmu a nemocenské pre zamestnanca, PN vzniknutá od 1. 1. 2026 ---------- */
export const SICKNESS_2026 = Object.freeze({ maxDailyBase: 100.2083, employerDays: 14, lowRateDays: 3, lowRate: 0.25, rate: 0.55 });
// PN vzniknutá v roku 2027: mení sa len maximálny denný vymeriavací základ (socpoist.sk/Zmeny2027, overené 30. 12. 2026).
export const SICKNESS_2027 = Object.freeze({ ...SICKNESS_2026, maxDailyBase: 106.5206 });
export const SICKNESS = Object.freeze({ 2026: SICKNESS_2026, 2027: SICKNESS_2027 });

export function sicknessBenefit({ monthlyGross, days }, p = SICKNESS_2026) {
  if (!Number.isFinite(monthlyGross) || monthlyGross < 0 || !Number.isInteger(days) || days < 1 || days > 366) return null;
  const raw = (monthlyGross * 12) / 365;
  const dailyBase = trunc4(Math.min(raw, p.maxDailyBase));
  const lowDays = Math.min(days, p.lowRateDays);
  const highEmployerDays = Math.max(0, Math.min(days, p.employerDays) - p.lowRateDays);
  const spDays = Math.max(0, days - p.employerDays);
  const employer = round2(dailyBase * p.lowRate * lowDays + dailyBase * p.rate * highEmployerDays);
  const socialInsurance = round2(dailyBase * p.rate * spDays);
  return { dailyBase, capped: raw > p.maxDailyBase, employer, socialInsurance, total: round2(employer + socialInsurance), spDays, employerDays: lowDays + highEmployerDays };
}

/* ---------- Výpovedná doba a odstupné (Zákonník práce § 62 a § 76) ---------- */
// reason: 'org' = § 63 ods. 1 písm. a) alebo b), 'health' = dlhodobá strata spôsobilosti podľa lekárskeho posudku,
// 'injury' = pracovný úraz alebo choroba z povolania, 'other' = iný dôvod výpovede zamestnávateľa, 'employee' = výpoveď zamestnanca
// form: 'notice' (výpoveď) or 'agreement' (dohoda)
export function severance({ monthlyAverage, years, reason = 'org', form = 'notice' }) {
  if (!Number.isFinite(monthlyAverage) || monthlyAverage < 0 || !Number.isFinite(years) || years < 0 || years > 60) return null;
  const qualifying = ['org', 'health', 'injury'].includes(reason);
  let noticeMonths = null;
  if (form === 'notice') {
    if (reason === 'employee' || reason === 'other') noticeMonths = years < 1 ? 1 : 2;
    else noticeMonths = years < 1 ? 1 : years < 5 ? 2 : 3;
  }
  let multiple = 0;
  if (reason === 'injury') multiple = 10;
  else if (qualifying && form === 'notice') multiple = years < 2 ? 0 : years < 5 ? 1 : years < 10 ? 2 : years < 20 ? 3 : 4;
  else if (qualifying && form === 'agreement') multiple = years < 2 ? 1 : years < 5 ? 2 : years < 10 ? 3 : years < 20 ? 4 : 5;
  return { noticeMonths, multiple, amount: round2(monthlyAverage * multiple), minimumOnly: true };
}

/* ---------- Odvody SZČO (zákon 461/2003 a 580/2004) ---------- */
// 2026: values valid from 1. 7. 2026 (Sociálna poisťovňa). 2027: from 1. 1. 2027, average wage 2025 = 1 620 € (ŠÚ SR).
export const SZCO = Object.freeze({
  2026: Object.freeze({ avgWage: 1524, minBase: 914.40, maxBase: 16764, specialBase: 396.24, noInsuranceUpTo: 2876.90, specialUpTo: 9144, healthMinBase: 762 }),
  2027: Object.freeze({ avgWage: 1620, minBase: 972, maxBase: 17820, specialBase: 421.20, noInsuranceUpTo: 2983.37, specialUpTo: 9720, healthMinBase: 810 }),
  coefficient: 1.486,
  funds: Object.freeze({ sickness: 0.044, oldAge: 0.18, disability: 0.06, reserve: 0.0475 }),
  healthRate: 0.16
});

export function socialFromBase(base) {
  return round2(Object.values(SZCO.funds).reduce((sum, rate) => sum + floor2(base * rate), 0));
}

export function szcoContributions({ year = 2026, income, taxBase }) {
  const p = SZCO[year];
  if (!p || !Number.isFinite(income) || income < 0 || !Number.isFinite(taxBase) || taxBase < 0 || taxBase > income + 0.005) return null;
  const formulaBase = taxBase / 12 / SZCO.coefficient;
  let mode, socialBase;
  if (income <= p.noInsuranceUpTo) { mode = 'none'; socialBase = 0; }
  else if (income <= p.specialUpTo) { mode = 'special'; socialBase = p.specialBase; }
  else { mode = 'formula'; socialBase = round2(Math.min(p.maxBase, Math.max(p.minBase, formulaBase))); }
  const social = socialBase ? socialFromBase(socialBase) : 0;
  const healthBase = round2(Math.max(p.healthMinBase, formulaBase));
  const health = round2(healthBase * SZCO.healthRate);
  return { mode, socialBase, social, healthBase, health, total: round2(social + health) };
}
