import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {rateLimited, onRequestPost} from '../functions/api/assistant.js';

const read = path => readFileSync(path, 'utf8');

test('homepage hero is a light inline SVG and the 3D library loads only on demand', () => {
  const home = read('src/pages/index.astro') + read('src/components/HomeRing.astro');
  const ui = read('src/lib/home-ring-ui.mjs');
  assert.doesNotMatch(home, /<img/, 'the hero must not wait for a picture');
  assert.match(home, /ringSvg\(/, 'the ring is rendered at build time');
  assert.doesNotMatch(home + ui, /from 'three'/);
  assert.match(ui, /await import\('\.\/ring3d\.mjs'\)/);
  assert.match(read('src/lib/ring3d.mjs'), /failIfMajorPerformanceCaveat/);
  assert.match(read('src/lib/ring3d.mjs'), /prefers-reduced-motion/);
});

test('static assets get long cache headers and basic security headers', () => {
  const headers = read('public/_headers');
  assert.match(headers, /\/_astro\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/);
  assert.match(headers, /Strict-Transport-Security:/);
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  assert.match(headers, /\/pwa-worker\.js\n\s+Cache-Control: no-cache/);
});

test('sitemap discovers every static page automatically and carries guide lastmod', () => {
  const sitemap = read('src/pages/sitemap.xml.ts');
  assert.match(sitemap, /import\.meta\.glob\('\.\/\*\*\/\*\.astro'\)/);
  assert.match(sitemap, /<lastmod>/);
  assert.ok(!existsSync('public/robots.txt'), 'robots.txt must come only from src/pages/robots.txt.ts');
});

test('every page has a large social preview image', () => {
  const base = read('src/layouts/Base.astro');
  assert.match(base, /property="og:image"/);
  assert.match(base, /summary_large_image/);
  assert.ok(existsSync('public/og-image.jpg'));
  assert.doesNotMatch(base, /pilotn/);
});

test('assistant rate limit blocks the eleventh request from one IP within a minute', () => {
  const now = 1_000_000;
  for (let i = 0; i < 10; i++) assert.equal(rateLimited('203.0.113.7', now + i), false);
  assert.equal(rateLimited('203.0.113.7', now + 20), true);
  assert.equal(rateLimited('203.0.113.8', now + 20), false);
  assert.equal(rateLimited('203.0.113.7', now + 61_000), false);
});

test('assistant answers 429 once a client exceeds the limit', async () => {
  const request = () => new Request('https://vsetko24.sk/api/assistant', {method: 'POST', headers: {'Content-Type': 'application/json', 'Origin': 'https://vsetko24.sk', 'CF-Connecting-IP': '198.51.100.9'}, body: JSON.stringify({question: 'xx'})});
  const statuses = [];
  for (let i = 0; i < 11; i++) statuses.push((await onRequestPost({request: request(), env: {}})).status);
  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(400));
  assert.equal(statuses[10], 429);
});
