import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {withPageHero} from '../src/lib/page-hero.mjs';

const main = body => `<main id="obsah" class="wrap main">${body}</main>`;

test('page header wraps breadcrumbs, heading and intro but nothing below them', () => {
  const html = withPageHero(main('<p class="eyebrow">Auto</p><h1>Nadpis</h1> <p class="intro">Úvod</p><section>Obsah</section>'), 'auto');
  assert.match(html, /<header class="page-hero"><img class="page-ring" src="\/images\/ring-auto\.webp"[^>]*><p class="eyebrow">Auto<\/p><h1>Nadpis<\/h1> <p class="intro">Úvod<\/p><\/header><section>/);
  assert.equal(html.match(/<h1/g).length, 1);
});

test('topic hubs reuse their own header and status lines stay outside', () => {
  assert.match(withPageHero(main('<header class="auto-hero" data-x><h1>A</h1></header>'), 'auto'), /<header class="page-hero auto-hero" data-x><img/);
  assert.match(withPageHero(main('<h1>A</h1><p class="status">x</p>'), 'data'), /<\/h1><\/header><p class="status">/);
});

test('markup that cannot be wrapped safely is returned unchanged', () => {
  const html = main('<div><h1>A</h1></div>');
  assert.equal(withPageHero(html, 'faq'), html);
});

test('every ring picture exists and Base uses the shared header', () => {
  for (const [, ring] of readFileSync('src/lib/page-hero.mjs', 'utf8').matchAll(/: '([\w-]+)'/g)) assert.ok(existsSync(`public/images/ring-${ring}.webp`), ring);
  assert.ok(existsSync('public/images/ring-ostatne.webp'));
  assert.match(readFileSync('src/layouts/Base.astro', 'utf8'), /withPageHero\(/);
});
