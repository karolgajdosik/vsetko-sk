import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {modelFor, semanticCatalog, mergeSources, onRequestPost, EMBEDDING_MODEL} from '../functions/api/assistant.js';
import {CATALOG} from '../functions/api/assistant-catalog.mjs';
import {buildIndex, documentsFor, toNdjson} from '../scripts/build-vector-index.mjs';
import {validPartner, partnersFor, GUIDE_PARTNER_CATEGORY} from '../src/lib/partners.mjs';

const read = f => readFileSync(f, 'utf8');
const byUrl = url => CATALOG.find(i => i.url === url);

test('AI model is opt-in through AI_MODEL with an allowlist', () => {
  assert.equal(modelFor({}), '@cf/meta/llama-3.1-8b-instruct-fp8-fast');
  assert.equal(modelFor({AI_MODEL: '@cf/google/gemma-3-12b-it'}), '@cf/google/gemma-3-12b-it');
  assert.equal(modelFor({AI_MODEL: '@cf/some/expensive-model'}), '@cf/meta/llama-3.1-8b-instruct-fp8-fast');
});

test('catalog entries carry stable ids usable as Vectorize ids', () => {
  const ids = new Set(CATALOG.map(i => i.id));
  assert.equal(ids.size, CATALOG.length);
  for (const id of ids) assert.match(id, /^[0-9a-f]{16}$/);
});

test('semantic search is off without a VECTORIZE binding and maps matches when bound', async () => {
  assert.deepEqual(await semanticCatalog({AI: {}}, 'otázka'), []);
  const target = byUrl('/navody/zmena-zdravotnej-poistovne/');
  const calls = [];
  const env = {
    AI: {run: async (model, input) => { calls.push([model, input]); return {shape: [1, 3], data: [[0.1, 0.2, 0.3]]}; }},
    VECTORIZE: {query: async (vector, opts) => { assert.deepEqual(vector, [0.1, 0.2, 0.3]); assert.equal(opts.topK, 5); return {matches: [{id: target.id, score: 0.82}, {id: 'unknown', score: 0.9}, {id: byUrl('/navody/prepis-auta/').id, score: 0.3}]}; }}
  };
  const found = await semanticCatalog(env, 'Môžem prejsť k inej poisťovni?');
  assert.deepEqual(found.map(i => i.url), ['/navody/zmena-zdravotnej-poistovne/']);
  assert.equal(calls[0][0], EMBEDDING_MODEL);
  assert.deepEqual(await semanticCatalog({AI: {run: async () => { throw new Error('down'); }}, VECTORIZE: {}}, 'x'), []);
});

test('semantic and keyword sources are interleaved without duplicates', () => {
  const a = {url: '/a/'}, b = {url: '/b/'}, c = {url: '/c/'};
  assert.deepEqual(mergeSources([b, c], [a, b]).map(i => i.url), ['/a/', '/b/', '/c/']);
  assert.equal(mergeSources([], new Array(8).fill(0).map((_, i) => ({url: '/' + i + '/'}))).length, 5);
});

test('assistant uses the configured model and semantic sources', async () => {
  const target = byUrl('/kalkulacky/odstupne/');
  let usedModel;
  const env = {
    AI_MODEL: '@cf/google/gemma-3-12b-it',
    AI: {run: async (model) => model === EMBEDDING_MODEL ? {data: [[1, 0]]} : (usedModel = model, {response: 'Odpoveď.'})},
    VECTORIZE: {query: async () => ({matches: [{id: target.id, score: 0.77}]})}
  };
  const request = new Request('https://vsetko24.sk/api/assistant', {method: 'POST', headers: {'Content-Type': 'application/json', Origin: 'https://vsetko24.sk'}, body: JSON.stringify({question: 'Koľko peňazí mi patrí, keď ma prepustia?'})});
  const body = await (await onRequestPost({request, env})).json();
  assert.equal(usedModel, '@cf/google/gemma-3-12b-it');
  assert.ok(body.sources.some(s => s.url === '/kalkulacky/odstupne/'));
});

test('vector index script embeds in batches and upserts NDJSON', async () => {
  const docs = documentsFor();
  assert.equal(docs.length, CATALOG.length);
  assert.ok(docs.find(d => d.id === byUrl('/navody/prepis-auta/').id).text.includes('Prepis'));
  assert.equal(toNdjson(['a'], [[1, 2]]), '{"id":"a","values":[1,2]}\n');
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({url, init});
    if (url.includes('/ai/run/')) { const n = JSON.parse(init.body).text.length; return new Response(JSON.stringify({success: true, result: {data: new Array(n).fill([0.5, 0.5])}})); }
    return new Response('{"success":true}');
  };
  const count = await buildIndex({accountId: 'acc', token: 'tok', fetchImpl, docs: docs.slice(0, 60)});
  assert.equal(count, 60);
  assert.equal(requests.length, 4);
  assert.match(requests[1].url, /\/vectorize\/v2\/indexes\/vsetko24-catalog\/upsert$/);
  assert.equal(requests[1].init.headers['Content-Type'], 'application/x-ndjson');
  assert.equal(requests[1].init.body.trim().split('\n').length, 50);
  await assert.rejects(buildIndex({accountId: 'a', token: 't', docs: docs.slice(0, 1), fetchImpl: async () => new Response('{"success":false}', {status: 403})}), /Embedding failed/);
});

test('affiliate offers are off by default, https only and clearly labelled', () => {
  assert.deepEqual(JSON.parse(read('src/data/partners.json')), []);
  const ok = {id: 'x', category: 'pzp', name: 'Partner', title: 'PZP', description: 'Popis', url: 'https://example.com/?a=1'};
  assert.ok(validPartner(ok));
  assert.ok(!validPartner({...ok, url: 'http://example.com/'}));
  assert.ok(!validPartner({...ok, category: 'kasino'}));
  assert.deepEqual(partnersFor([ok], 'energie'), []);
  assert.equal(GUIDE_PARTNER_CATEGORY['zmena-dodavatela-energii'], 'energie');
  const component = read('src/components/PartnerOffers.astro');
  assert.match(component, /Reklama · partnerské odkazy/);
  assert.match(component, /rel="sponsored noopener noreferrer"/);
  assert.match(read('src/pages/partnerske-odkazy/index.astro'), /Nepoužívame reklamné bannery/);
});

test('search engine verification tags come only from environment variables', () => {
  const base = read('src/layouts/Base.astro');
  assert.match(base, /PUBLIC_GOOGLE_SITE_VERIFICATION/);
  assert.match(base, /\{googleVerification && <meta name="google-site-verification"/);
  assert.match(base, /\{bingVerification && <meta name="msvalidate\.01"/);
});
