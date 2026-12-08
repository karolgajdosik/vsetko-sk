// Kept self-contained so pages using it do not share a client chunk with the generic calculators.
const annuity = (principal, annualRate, years) => { const n = years * 12, r = annualRate / 1200; return r === 0 ? principal / n : principal * r / (1 - (1 + r) ** (-n)); };

const cents = n => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Monthly mortgage schedule with an optional fixed extra monthly payment.
 * Returns the regular payment, totals, the payoff month and the balance at the end of the fixation.
 */
export function mortgagePlan({ principal, rate, years, fixationYears = 0, extra = 0 }) {
  if (![principal, rate, years, fixationYears, extra].every(Number.isFinite) || principal <= 0 || rate < 0 || years <= 0 || extra < 0) return null;
  const payment = annuity(principal, rate, years);
  const r = rate / 1200;
  const months = Math.round(years * 12);
  const fixationMonths = Math.min(months, Math.max(0, Math.round(fixationYears * 12)));
  let balance = principal, interest = 0, paid = 0, month = 0, balanceAtFixation = fixationMonths === 0 ? principal : null;
  const yearly = [];
  let yearInterest = 0, yearPrincipal = 0;
  while (balance > 0.005 && month < months) {
    month++;
    const monthInterest = balance * r;
    const due = Math.min(balance + monthInterest, payment + extra);
    const principalPart = due - monthInterest;
    balance = Math.max(0, balance - principalPart);
    interest += monthInterest; paid += due;
    yearInterest += monthInterest; yearPrincipal += principalPart;
    if (month === fixationMonths) balanceAtFixation = balance;
    if (month % 12 === 0 || balance <= 0.005) {
      yearly.push({ year: Math.ceil(month / 12), principal: cents(yearPrincipal), interest: cents(yearInterest), balance: cents(balance) });
      yearInterest = 0; yearPrincipal = 0;
    }
  }
  return {
    payment: cents(payment),
    totalPaid: cents(paid),
    totalInterest: cents(interest),
    payoffMonths: month,
    balanceAtFixation: cents(balanceAtFixation ?? 0),
    yearly
  };
}
