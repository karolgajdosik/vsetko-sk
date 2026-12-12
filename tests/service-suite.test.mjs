import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';
test('AI search uses local catalog',()=>{const s=readFileSync('src/pages/ai.astro','utf8');assert.ok(s.includes("import catalog from '../data/search.json'"));assert.ok(s.includes('knowledge-query'));});
