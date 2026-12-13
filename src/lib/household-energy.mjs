// Annual household energy cost from the customer's own price list (electricity and gas).
// Formula per commodity: consumption × variable price per kWh + 12 × monthly fixed fees.
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const valid = n => Number.isFinite(n) && n >= 0;

export function commodityCost({ kwh, pricePerKwh, monthlyFee }) {
  if (![kwh, pricePerKwh, monthlyFee].every(valid) || kwh > 1e6 || pricePerKwh > 10 || monthlyFee > 10000) return null;
  const variable = round2(kwh * pricePerKwh), fixed = round2(monthlyFee * 12);
  return { variable, fixed, yearly: round2(variable + fixed), monthly: round2((variable + fixed) / 12) };
}

export function householdEnergy({ electricity, gas }) {
  const e = electricity ? commodityCost(electricity) : { variable: 0, fixed: 0, yearly: 0, monthly: 0 };
  const g = gas ? commodityCost(gas) : { variable: 0, fixed: 0, yearly: 0, monthly: 0 };
  if (!e || !g) return null;
  const yearly = round2(e.yearly + g.yearly);
  return { electricity: e, gas: g, yearly, monthly: round2(yearly / 12) };
}

/** Fuel cost of a trip: distance in km, consumption per 100 km and price per unit. */
export function tripFuelCost({ km, per100, price }) {
  if (![km, per100, price].every(valid) || km > 100000 || per100 > 100 || price > 100) return null;
  const units = km / 100 * per100;
  return { units: Math.round(units * 100) / 100, cost: round2(units * price), perKm: km > 0 ? Math.round(units * price / km * 1000) / 1000 : 0 };
}
