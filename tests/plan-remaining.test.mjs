import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {parentalAllowance, sicknessBenefit, severance, szcoContributions, socialFromBase} from '../src/lib/work-benefits.mjs';
import {dueReminders} from '../src/lib/deadline-center.mjs';

const read = f => readFileSync(f, 'utf8');

test('SZČO contributions reproduce Sociálna poisťovňa amounts (per-fund rounding down)', () => {
  assert.equal(socialFromBase(914.40), 303.11);
  assert.equal(socialFromBase(396.24), 131.34);
  assert.equal(socialFromBase(972), 322.21);
  assert.equal(socialFromBase(421.20), 139.61);
  assert.equal(szcoContributions({income: 2500, taxBase: 1000}).mode, 'none');
  assert.equal(szcoContributions({income: 6000, taxBase: 2400}).social, 131.34);
  assert.equal(szcoContributions({year: 2027, income: 12000, taxBase: 4800}).total, 451.81);
  const r = szcoContributions({income: 30000, taxBase: 24000});
  assert.deepEqual([r.socialBase, r.social, r.health, r.total], [1345.9, 446.15, 215.34, 661.49]);
  assert.equal(szcoContributions({income: 100, taxBase: 200}), null);
});

test('parental allowance uses the 2026 and 2027 decree amounts', () => {
  assert.equal(parentalAllowance({hadMaternity: true}).monthly, 500.10);
  assert.equal(parentalAllowance({}).monthly, 364.80);
  assert.equal(parentalAllowance({year: 2027, hadMaternity: true}).monthly, 519.60);
  assert.equal(parentalAllowance({year: 2027}).monthly, 379);
  assert.equal(parentalAllowance({children: 2}).monthly, 456);
  assert.equal(parentalAllowance({year: 2025}), null);
});

test('sickness: employer pays 14 days (25 % then 55 %), Sociálna poisťovňa from day 15', () => {
  const r = sicknessBenefit({monthlyGross: 1200, days: 43});
  assert.deepEqual([r.dailyBase, r.employer, r.socialInsurance, r.spDays], [39.452, 268.27, 629.26, 29]);
  assert.equal(sicknessBenefit({monthlyGross: 1200, days: 10}).socialInsurance, 0);
  assert.ok(sicknessBenefit({monthlyGross: 10000, days: 30}).capped);
});

test('severance and notice follow § 62 and § 76 Zákonníka práce', () => {
  assert.deepEqual(severance({monthlyAverage: 1500, years: 7}), {noticeMonths: 3, multiple: 2, amount: 3000, minimumOnly: true});
  assert.equal(severance({monthlyAverage: 1500, years: 7, form: 'agreement'}).amount, 4500);
  assert.equal(severance({monthlyAverage: 1000, years: 1.5}).multiple, 0);
  assert.equal(severance({monthlyAverage: 1000, years: 1.5, form: 'agreement'}).multiple, 1);
  assert.equal(severance({monthlyAverage: 1000, years: 25, form: 'agreement'}).multiple, 5);
  assert.equal(severance({monthlyAverage: 1000, years: 3, reason: 'injury'}).multiple, 10);
  assert.deepEqual([severance({monthlyAverage: 1000, years: 8, reason: 'employee'}).noticeMonths, severance({monthlyAverage: 1000, years: 8, reason: 'employee'}).multiple], [2, 0]);
  assert.equal(severance({monthlyAverage: 1000, years: 8, reason: 'other'}).noticeMonths, 2);
  assert.equal(severance({monthlyAverage: 1000, years: 0.5}).noticeMonths, 1);
});

test('calculator page examples match the code', () => {
  assert.match(read('src/pages/kalkulacky/odvody-szco.astro'), /446,15 € a zdravotné 215,34 € mesačne, spolu 661,49 €/);
  assert.match(read('src/pages/kalkulacky/nemocenske.astro'), /268,27 €.*629,26 €.*897,53 €/s);
  assert.match(read('src/pages/kalkulacky/odstupne.astro'), /najmenej 3 000 €.*najmenej 4 500 €/s);
  assert.match(read('src/pages/kalkulacky/rodicovsky-prispevok.astro'), /500,10 € mesačne, teda 6 001,20 €/);
});

test('due reminders respect the chosen reminder window and stay local', () => {
  const items = [
    {id: 'a', title: 'STK', date: '2027-01-10', reminderDays: 14},
    {id: 'b', title: 'PZP', date: '2027-03-01', reminderDays: 30},
    {id: 'c', title: 'Bez pripomienky', date: '2027-01-02', reminderDays: 0},
    {id: 'd', title: 'Po termíne', date: '2026-12-28', reminderDays: 7}
  ];
  assert.deepEqual(dueReminders(items, '2027-01-01').map(i => i.id), ['d', 'a']);
  assert.deepEqual(dueReminders('x', '2027-01-01'), []);
  const component = read('src/components/DueReminders.astro');
  assert.doesNotMatch(component, /fetch\(|sendBeacon|XMLHttpRequest/);
});

test('guide feedback is stored only in the browser', () => {
  const source = read('src/components/ContentTrust.astro');
  assert.match(source, /Pomohol vám tento návod\?/);
  assert.match(source, /v24-guide-feedback-v1/);
  assert.doesNotMatch(source, /fetch\(|sendBeacon|XMLHttpRequest/);
});

test('monthly overview and RSS feed exist and link to published pages', () => {
  const months = JSON.parse(read('src/data/monthly-tasks.json'));
  assert.ok(months.length >= 12);
  for (const m of months) { assert.match(m.month, /^\d{4}-\d{2}$/); assert.ok(m.items.length >= 2); for (const i of m.items) assert.match(i.href, /^\/[a-z0-9/-]*\/(#[a-z0-9-]+)?$/); }
  assert.ok(existsSync('src/pages/co-vybavit/rss.xml.ts'));
  assert.match(read('src/layouts/Base.astro'), /application\/rss\+xml/);
});

test('a single shared stylesheet replaces the layered V10 file', () => {
  assert.ok(!existsSync('public/design-v10.css'));
  const css = read('public/site.css');
  assert.match(css, /V10 Graphite & Electric Blue/);
  assert.match(css, /\.orbit-header/);
});
