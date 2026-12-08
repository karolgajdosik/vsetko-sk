import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mortgagePlan} from '../src/lib/mortgage.mjs';
import {MATERNITY_2026, maternityBenefit} from '../src/lib/maternity-2026.mjs';

test('mortgage plan matches the worked example on the calculator page', () => {
  const plan = mortgagePlan({principal: 150000, rate: 4, years: 30, fixationYears: 5});
  assert.equal(plan.payment, 716.12);
  assert.equal(plan.totalInterest, 107804.26);
  assert.equal(plan.balanceAtFixation, 135671.27);
  assert.equal(plan.payoffMonths, 360);
  assert.equal(plan.yearly.length, 30);
  const faster = mortgagePlan({principal: 150000, rate: 4, years: 30, fixationYears: 5, extra: 100});
  assert.equal(faster.payoffMonths, 286);
  assert.equal(Math.round((plan.totalInterest - faster.totalInterest) * 100) / 100, 25205.87);
  const page = readFileSync('src/pages/kalkulacky/hypotekarna-kalkulacka.astro', 'utf8');
  for (const figure of ['716,12 €', '107 804,26 €', '135 671,27 €', '286 mesiacov', '25 205,87 €']) assert.ok(page.includes(figure), figure);
});

test('mortgage plan handles zero interest and rejects invalid input', () => {
  assert.equal(mortgagePlan({principal: 12000, rate: 0, years: 1}).payment, 1000);
  assert.equal(mortgagePlan({principal: 0, rate: 4, years: 30}), null);
  assert.equal(mortgagePlan({principal: 1000, rate: 4, years: 0}), null);
});

test('maternity benefit reproduces the official 2026 maximums', () => {
  assert.equal(MATERNITY_2026.maxDailyBase, 100.2083);
  const max = maternityBenefit({monthlyGross: 10000});
  assert.equal(max.capped, true);
  assert.equal(max.daily, 75.156225);
  assert.equal(max.month30, 2254.7);
  assert.equal(max.month31, 2329.9);
});

test('maternity example on the page stays in sync', () => {
  const r = maternityBenefit({monthlyGross: 1500, weeks: 34});
  assert.equal(r.dailyBase, 49.3151);
  assert.equal(r.month30, 1109.6);
  assert.equal(r.total, 8802.8);
  const page = readFileSync('src/pages/kalkulacky/materska.astro', 'utf8');
  for (const figure of ['49,3151 €', '36,99 €', '1 109,60 €', '8 802,80 €']) assert.ok(page.includes(figure), figure);
});
