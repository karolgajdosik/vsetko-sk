import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rankCatalog, onRequestPost} from '../functions/api/assistant.js';

const search = JSON.parse(readFileSync('src/data/search.json', 'utf8'));
const catalog = search.filter(i => i.url.startsWith('/') && !i.url.includes('#')).map(i => ({title: i.title, url: i.url, description: i.description || '', keywords: i.keywords || ''}));

test('assistant grounding covers newly published guides via the search index', () => {
  assert.equal(rankCatalog(catalog, ['poziadat', 'rocne', 'zuctovanie'])[0].url, '/navody/rocne-zuctovanie-dane/');
  assert.equal(rankCatalog(catalog, ['zmenit', 'zdravotnu', 'poistovnu'])[0].url, '/navody/zmena-zdravotnej-poistovne/');
  assert.equal(rankCatalog(catalog, ['prepis', 'auta', 'doklady'])[0].url, '/navody/prepis-auta/');
  assert.deepEqual(rankCatalog(catalog, ['pocasie']), []);
});

test('model receives published guide steps as grounding and returns catalog sources', async () => {
  let messages;
  const env = {AI: {run: async (_model, input) => { messages = input.messages; return {response: 'Odpoveď.'}; }}};
  const request = new Request('https://vsetko24.sk/api/assistant', {method: 'POST', headers: {'Content-Type': 'application/json', 'Origin': 'https://vsetko24.sk'}, body: JSON.stringify({question: 'Dokedy treba zmeniť zdravotnú poisťovňu?'})});
  const response = await onRequestPost({request, env});
  const body = await response.json();
  assert.equal(body.mode, 'ai');
  assert.equal(body.sources[0].url, '/navody/zmena-zdravotnej-poistovne/');
  assert.match(messages[0].content, /30\. septembra/);
});

test('committed assistant catalog matches the current search index and guides', async () => {
  const {assistantCatalogSource} = await import('../scripts/build-assistant-catalog.mjs');
  assert.equal(readFileSync('functions/api/assistant-catalog.mjs', 'utf8'), assistantCatalogSource(), 'Run: node scripts/build-assistant-catalog.mjs');
});
