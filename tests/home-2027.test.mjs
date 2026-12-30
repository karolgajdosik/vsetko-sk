import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {netWage, NET_WAGE_2027} from '../src/lib/net-wage-2026.mjs';
import {maternityBenefit, MATERNITY_2027} from '../src/lib/maternity-2026.mjs';
import {sicknessBenefit, SICKNESS_2027, SZCO, socialFromBase} from '../src/lib/work-benefits.mjs';
import {MONTHS, YEAR_2027, MINIMUM_WAGE, startMonth} from '../src/lib/year-2027.mjs';
import {QUIZ, QUIZ_LENGTH, pickQuiz} from '../src/lib/quiz.mjs';
import {ringSvg} from '../src/lib/ring-svg.mjs';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const page = href => {
  const path = href.split('#')[0].replace(/^\/|\/$/g, '');
  if (path.startsWith('navody/')) return json('src/data/guides.json').some(g => 'navody/' + g.slug === path);
  return [`src/pages/${path}.astro`, `src/pages/${path}/index.astro`].some(existsSync) || json('src/data/calculators.json').some(c => 'kalkulacky/' + c.slug === path);
};

test('2027 tax parameters follow from the subsistence minimum of 295.22 € (opatrenie 155/2026 Z. z.)', () => {
  const close = (a, b) => assert.ok(Math.abs(a - b) < 0.006, `${a} vs ${b}`);
  close(NET_WAGE_2027.monthlyAllowance, 295.22 * 21 / 12);
  const text = JSON.stringify(NET_WAGE_2027);
  for (const [multiple, value] of [[154.8, 3808.34], [212.4, 5225.39], [264, 6494.84]]) { close(295.22 * multiple / 12, value); assert.ok(text.includes(String(value))); }
});

test('2027 net wage, maternity and sickness benefits', () => {
  assert.equal(MINIMUM_WAGE[2027], 972);
  assert.equal(netWage({gross: 972}, NET_WAGE_2027).net, 772.11);
  assert.equal(netWage({gross: 1500}, NET_WAGE_2027).net, 1138.2);
  assert.equal(netWage({gross: 1500}).net, 1134.51);
  assert.equal(maternityBenefit({monthlyGross: 1e5, weeks: 34}, MATERNITY_2027).month30, 2396.8);
  assert.ok(sicknessBenefit({monthlyGross: 1e5, days: 30}, SICKNESS_2027).total > sicknessBenefit({monthlyGross: 1e5, days: 30}).total);
  assert.equal(socialFromBase(SZCO[2027].minBase), 322.21);
});

test('year ring has twelve months, the same deadlines as the calendar and working links', () => {
  assert.equal(YEAR_2027.length, 12);
  const due = YEAR_2027.filter(m => m.due).map(m => m.due);
  const official = json('src/data/tax-deadlines-2027.json');
  assert.deepEqual(due.map(d => [d.date, d.href]), official.map(d => [d.date, d.href]));
  YEAR_2027.forEach((m, i) => {
    if (m.due) assert.equal(Number(m.due.date.slice(5, 7)), i + 1, MONTHS[i]);
    for (const item of [...m.tasks, ...(m.due ? [m.due] : [])]) assert.ok(page(item.href), item.href);
  });
});

test('year ring opens at the nearest deadline', () => {
  assert.equal(startMonth(new Date(2026, 11, 31)), 1);
  assert.equal(startMonth(new Date(2027, 1, 15)), 1);
  assert.equal(startMonth(new Date(2027, 1, 16)), 2);
  assert.equal(startMonth(new Date(2027, 10, 5)), 10);
});

test('quiz questions are valid, link to existing pages and never repeat in one game', () => {
  assert.ok(QUIZ.length >= QUIZ_LENGTH * 2);
  assert.equal(new Set(QUIZ.map(q => q.question)).size, QUIZ.length);
  for (const q of QUIZ) {
    assert.equal(q.options.length, 3, q.question);
    assert.equal(new Set(q.options).size, 3, q.question);
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 3, q.question);
    assert.ok(q.why.length > 10 && page(q.href), q.question + ' ' + q.href);
  }
  for (let i = 0; i < 50; i++) assert.equal(new Set(pickQuiz()).size, QUIZ_LENGTH);
});

test('flat ring draws one path per part', () => {
  const svg = ringSvg([{v: 3, color: 0xff, text: 'A'}, {v: 1, color: 0xff00}]);
  assert.equal(svg.match(/<path/g).length, 2);
  assert.doesNotMatch(svg, /NaN/);
});
