import { netWage, NET_WAGE } from './net-wage-2026.mjs';
import { wageRing } from './home-ring.mjs';
import { flatRing } from './ring-svg.mjs';
import { MONTHS, YEAR_2027, startMonth } from './year-2027.mjs';
import { pickQuiz } from './quiz.mjs';

const $ = id => document.getElementById('vr-' + id);
const root = document.getElementById('prstenec'), title = root.querySelector('h1');
const eur = (n, d = 2) => new Intl.NumberFormat('sk-SK', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n) + ' €';
const TITLES = { pay: 'Koľko vám z výplaty naozaj zostane', year: 'Čo a dokedy vybaviť v roku 2027', quiz: 'Vyznáte sa v peniazoch a úradoch?' };
const DUE = 0xff6f55, BLUE = 0x245bff, LIT = 0x18c3dc, DARK = 0x24397f, MISS = 0x7a2f45, TOP = Math.PI / 2;
let mode = 'pay', year = 2027, month = startMonth(), quiz = [], at = 0, lit = [];
let ring = flatRing($('svg'));

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const middle = (a, b) => { $('mid-1').textContent = a; $('mid-2').textContent = b; };

function drawPay(keep) {
  const gross = Number($('gross').value), w = netWage({ gross }, NET_WAGE[year]);
  $('gross-out').textContent = eur(gross, 0);
  $('gross').setAttribute('aria-valuetext', eur(gross, 0));
  for (const k of ['net', 'social', 'health', 'tax']) $(k).textContent = eur(w[k]);
  const more = netWage({ gross }, NET_WAGE[2027]).net - netWage({ gross }, NET_WAGE[2026]).net;
  $('gain').querySelector('b').textContent = eur(more);
  root.querySelectorAll('[data-year]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.year) === year)));
  middle(eur(w.net), 'čistá mzda');
  const r = wageRing(w);
  ring.set(r.parts, { start: r.start, keep, turn: 0 });
}

function drawYear(first) {
  const { due, tasks } = YEAR_2027[month];
  $('month').textContent = MONTHS[month];
  $('tasks').replaceChildren(...(due ? [el('li', { className: 'due' }, el('a', { href: due.href, textContent: due.text }))] : []), ...tasks.map(t => el('li', {}, el('a', { href: t.href, textContent: t.text }))));
  middle(due ? due.label : MONTHS[month], due ? 'dôležitý termín' : 'bez pevného termínu');
  if (first) ring.set(YEAR_2027.map((m, i) => ({ v: 1, color: m.due ? DUE : BLUE, up: m.due ? .25 : 0, text: MONTHS[i].slice(0, 3), small: true })), { start: TOP, clockwiseFlat: true });
  YEAR_2027.forEach((m, i) => ring.lift(i, i === month ? .62 : m.due ? .25 : 0, i === month ? .55 : .12));
  ring.front(month);
}

const score = () => lit.filter(Boolean).length;
const showScore = () => middle(`${score()} z ${quiz.length}`, 'rozsvietených dielov');
function drawQuiz(first) {
  if (!quiz.length) quiz = pickQuiz();
  if (first) ring.set(quiz.map((_, i) => ({ v: 1, color: lit[i] ? LIT : lit[i] === false ? MISS : DARK, glow: lit[i] ? .6 : .12, up: lit[i] ? .5 : 0, text: String(i + 1) })), { start: TOP, turn: 0, clockwiseFlat: true });
  showScore();
  if (at >= quiz.length) {
    const n = score();
    title.textContent = n >= 7 ? 'Na úrade vás nič neprekvapí' : n >= 4 ? 'Slušný základ' : 'Dobre, že ste sem prišli';
    const again = el('button', { type: 'button', className: 'vr-next', textContent: 'Hrať s novými otázkami' });
    again.onclick = () => { quiz = []; at = 0; lit = []; title.textContent = TITLES.quiz; drawQuiz(true); $('quiz').querySelector('button').focus({ preventScroll: true }); };
    $('quiz').replaceChildren(el('p', { className: 'vr-lead', textContent: `Rozsvietili ste ${n} z ${quiz.length} dielov prstenca.` }), again);
    again.focus({ preventScroll: true });
    return;
  }
  const item = quiz[at], current = at;
  ring.front(at);
  const why = el('div'); why.setAttribute('aria-live', 'polite');
  const buttons = item.options.map((text, i) => {
    const b = el('button', { type: 'button', textContent: text });
    b.onclick = () => {
      const ok = i === item.answer;
      buttons.forEach(x => { x.disabled = true; });
      buttons[item.answer].className = 'ok';
      if (!ok) b.className = 'bad';
      lit[current] = ok;
      ring.color(current, ok ? LIT : MISS);
      ring.lift(current, ok ? .5 : 0, ok ? .65 : .2);
      showScore();
      const next = el('button', { type: 'button', className: 'vr-next', textContent: current + 1 < quiz.length ? 'Ďalšia otázka' : 'Ukázať výsledok' });
      next.onclick = () => { at = current + 1; drawQuiz(); if (at < quiz.length) $('quiz').querySelector('.vr-opts button').focus({ preventScroll: true }); };
      why.replaceChildren(el('p', { className: 'vr-why' }, `${ok ? 'Správne.' : 'Nie, správne je: ' + item.options[item.answer] + '.'} ${item.why} `, el('a', { href: item.href, textContent: 'Viac k téme' })), next);
      next.focus({ preventScroll: true });
    };
    return b;
  });
  $('quiz').replaceChildren(el('p', { className: 'vr-q', textContent: item.question }), el('div', { className: 'vr-opts' }, ...buttons), why);
}

function show(next, keepRing) {
  mode = next;
  root.dataset.mode = next;
  title.textContent = TITLES[next];
  for (const tab of tabs) {
    const on = tab.dataset.tab === next;
    tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1;
    $('p-' + tab.dataset.tab).hidden = !on;
  }
  ({ pay: () => drawPay(keepRing), year: () => drawYear(true), quiz: () => drawQuiz(true) })[next]();
}

const tabs = [...root.querySelectorAll('[data-tab]')];
tabs.forEach((tab, i) => {
  tab.onclick = () => show(tab.dataset.tab);
  tab.onkeydown = e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); const t = tabs[(i + step + tabs.length) % tabs.length]; show(t.dataset.tab); t.focus(); }
  };
});
$('gross').oninput = () => drawPay(true);
root.querySelectorAll('[data-year]').forEach(b => { b.onclick = () => { year = Number(b.dataset.year); drawPay(true); }; });
$('prev').onclick = () => { month = (month + 11) % 12; drawYear(); };
$('next').onclick = () => { month = (month + 1) % 12; drawYear(); };
if (location.hash === '#kviz') show('quiz');
else if (location.hash === '#rok') show('year');
else if (Number($('gross').value) !== 1500) drawPay(); // value restored by the browser

// 3D only after load, never on data saver, and not on software rendering (createRing throws there and the SVG stays).
async function upgrade() {
  if (navigator.connection?.saveData) return;
  let force = false;
  try { force = localStorage.getItem('v24-3d') === 'force'; } catch {}
  try {
    const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: !force });
    if (!probe) return;
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    const { createRing } = await import('./ring3d.mjs');
    ring = createRing($('stage'), i => { if (mode === 'year') { month = i; drawYear(); } }, { force });
    $('stage').classList.add('is-3d');
    show(mode);
  } catch { /* the flat ring stays */ }
}
const later = () => (window.requestIdleCallback || (f => setTimeout(f, 200)))(upgrade, { timeout: 3000 });
if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true });
