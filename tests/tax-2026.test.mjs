import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TAX_2026, taxpayerAllowance, annualIncomeTax, bonusMonths, childBonus, annualSettlement} from '../src/lib/tax-2026.mjs';

test('2026 parameters match the Finančná správa figures', () => {
  assert.equal(TAX_2026.allowanceMax, 5966.73);
  assert.equal(TAX_2026.allowanceFullUntil, 26083.13);
  assert.deepEqual(TAX_2026.bands.slice(0, 3).map(b => b[0]), [43983.32, 60349.21, 75010.32]);
  assert.equal(TAX_2026.bonusReductionThreshold, 27432);
});

test('taxpayer allowance is full, tapers by a third and reaches zero', () => {
  assert.equal(taxpayerAllowance(20000), 5966.73);
  assert.equal(taxpayerAllowance(30000), 4661.11);
  assert.equal(taxpayerAllowance(43983.33), 0);
  assert.equal(taxpayerAllowance(3000), 3000);
});

test('progressive tax uses all four bands and rounds down', () => {
  assert.equal(annualIncomeTax(10000), 1900);
  assert.equal(annualIncomeTax(50000), 9861);
  assert.equal(annualIncomeTax(0), 0);
});

test('bonus months follow the 15th and 18th birthday months', () => {
  assert.deepEqual(bonusMonths('2011-05-10'), {under15: 5, from15: 7});
  assert.deepEqual(bonusMonths('2008-03-01'), {under15: 0, from15: 3});
  assert.deepEqual(bonusMonths('2026-10-02'), {under15: 3, from15: 0});
  assert.deepEqual(bonusMonths('2000-01-01'), {under15: 0, from15: 0});
  assert.equal(bonusMonths('nope'), null);
});

test('child bonus applies the official reduction example and percentage cap', () => {
  const reduced = childBonus([{under15: 12}, {under15: 12}], 30000);
  assert.equal(reduced.reductionPerChild, 256.8);
  assert.equal(reduced.total, 1886.4);
  const capped = childBonus([{under15: 12}], 3000);
  assert.equal(capped.cap, 870);
  assert.equal(capped.total, 870);
  assert.equal(childBonus([{under15: 12}], 100000).total, 0);
});

test('annual settlement reproduces the worked example on the calculator page', () => {
  const r = annualSettlement({income: 18000, insurance: 2592, advances: 1720});
  assert.equal(r.partialBase, 15408);
  assert.equal(r.taxable, 9441.27);
  assert.equal(r.tax, 1793.84);
  assert.equal(r.result, 73.84);
  const page = readFileSync('src/pages/kalkulacky/rocne-zuctovanie.astro', 'utf8');
  for (const figure of ['15 408 €', '9 441,27 €', '1 793,84 €', '73,84 €']) assert.ok(page.includes(figure), figure);
});

test('unpaid bonus turns into a refund', () => {
  const r = annualSettlement({income: 18000, insurance: 2592, advances: 1793.84, children: [{under15: 12}], bonusPaid: 0});
  assert.equal(r.result, -1200);
});
