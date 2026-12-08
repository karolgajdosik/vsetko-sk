import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const calculators = json('src/data/calculators.json');
const guides = json('src/data/calculator-guides.json');
const meta = json('src/data/meta-descriptions.json');

test('every calculator kind has an explanation, tips, questions and related links', () => {
  for (const tool of calculators) {
    const guide = guides[tool.kind];
    assert.ok(guide, `missing guide for ${tool.kind}`);
    assert.ok(guide.how.length >= 2 && guide.how.every(p => p.length > 80), tool.kind);
    assert.ok(guide.tips.length >= 3, tool.kind);
    assert.ok(guide.faq.length >= 2 && guide.faq.every(f => f.q.endsWith('?') && f.a.length > 40), tool.kind);
    assert.ok(guide.related.length >= 2 && guide.related.every(r => r.url.startsWith('/') && r.url.endsWith('/')), tool.kind);
    assert.equal(guide.labels.length, 3, tool.kind);
  }
});

test('meta description overrides point at real pages and have a useful length', () => {
  const pageExists = path => {
    const parts = path.split('/').filter(Boolean);
    if (parts.length === 0) return existsSync('src/pages/index.astro');
    const [section, slug] = parts;
    if (parts.length === 1) return existsSync(`src/pages/${section}.astro`) || existsSync(`src/pages/${section}/index.astro`);
    const dynamic = {navody: 'guides', kalkulacky: 'calculators', sprievodca: 'scenarios', sluzby: 'hubs', nastroje: 'suite-tools'}[section];
    if (dynamic && json(`src/data/${dynamic}.json`).some(item => item.slug === slug)) return true;
    return existsSync(`src/pages/${section}/${slug}.astro`);
  };
  for (const [path, text] of Object.entries(meta)) {
    assert.match(path, /^\/.*\/$/, path);
    assert.ok(pageExists(path), `no page for ${path}`);
    assert.ok(text.length >= 100 && text.length <= 165, `${path}: ${text.length} chars`);
  }
});

test('layout applies meta overrides and emits breadcrumbs outside guides', () => {
  const base = readFileSync('src/layouts/Base.astro', 'utf8');
  assert.match(base, /meta-descriptions\.json/);
  assert.match(base, /BreadcrumbList/);
  assert.match(base, /section === 'navody'/);
});
