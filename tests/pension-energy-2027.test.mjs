import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {retirementAge, oldAgePension, estimatePomb, PENSION} from '../src/lib/pension-2027.mjs';
import {householdEnergy, commodityCost, tripFuelCost} from '../src/lib/household-energy.mjs';

test('retirement age follows Sociálna poisťovňa tables for 1963–1968', () => {
  assert.deepEqual(retirementAge({birthDate: '1966-05-10', children: 0}), {supported: true, year: 1966, ageYears: 64, ageMonths: 0, reductionMonths: 0, reached: '2030-05-10'});
  const r = retirementAge({birthDate: '1965-02-01', children: 2});
  assert.equal(`${r.ageYears} r. ${r.ageMonths} m.`, '62 r. 10 m.');
  assert.equal(r.reached.slice(0, 7), '2027-12');
  assert.equal(retirementAge({birthDate: '1964-11-30', children: 5}).reductionMonths, 18, 'reduction is capped at 18 months');
  assert.equal(retirementAge({birthDate: '1968-01-31', children: 3}).ageYears * 12 + retirementAge({birthDate: '1968-01-31', children: 3}).ageMonths, 62 * 12 + 8);
  assert.equal(retirementAge({birthDate: '1963-08-31', children: 1}).reached, '2026-08-31');
});

test('unknown cohorts and invalid input are not guessed', () => {
  assert.deepEqual(retirementAge({birthDate: '1972-03-01'}), {supported: false, year: 1972});
  assert.equal(retirementAge({birthDate: 'x'}), null);
  assert.equal(retirementAge({birthDate: '1965-01-01', children: -1}), null);
});

test('old-age pension = POMB × years × ADH, rounded up to 10 cents', () => {
  assert.equal(PENSION.adh[2027], 20.936);
  assert.deepEqual(oldAgePension({pomb: 1, years: 40, adh: PENSION.adh[2027]}), {period: 40, raw: 837.44, monthly: 837.5});
  assert.equal(oldAgePension({pomb: 0.8, years: 42, days: 0, adh: 19.7633}).monthly, 664.1);
  assert.equal(oldAgePension({pomb: 4, years: 40, adh: 20.936}), null);
  assert.equal(estimatePomb(810, 1620), 0.5);
});

test('household energy and trip cost', () => {
  assert.deepEqual(commodityCost({kwh: 2500, pricePerKwh: 0.2, monthlyFee: 8}), {variable: 500, fixed: 96, yearly: 596, monthly: 49.67});
  const h = householdEnergy({electricity: {kwh: 2500, pricePerKwh: 0.2, monthlyFee: 8}, gas: {kwh: 12000, pricePerKwh: 0.06, monthlyFee: 10}});
  assert.equal(h.yearly, 596 + 840);
  assert.equal(householdEnergy({electricity: {kwh: -1, pricePerKwh: 0.2, monthlyFee: 0}}), null);
  assert.deepEqual(tripFuelCost({km: 200, per100: 6.5, price: 1.533}), {units: 13, cost: 19.93, perKm: 0.1});
});

test('fuel prices data has an official source and plausible values', () => {
  const fuel = JSON.parse(readFileSync('src/data/fuel-prices.json', 'utf8'));
  assert.match(fuel.sourceUrl, /^https:\/\/[^/]*statistics\.sk\//);
  assert.match(fuel.published, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(fuel.fuels.length >= 4 && fuel.fuels.every(f => f.price > 0.3 && f.price < 5));
});
