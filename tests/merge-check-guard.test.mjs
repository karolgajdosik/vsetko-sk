import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

// Pravidlá zlučovania sú od jednotného štandardu (.github/AUTOMATIZACIA.md) v zdieľanom
// .github/automatizacia/zlucovanie.py. Tento test stráži, že scenáre pokrývajú všetky ochrany
// a že prechádzajú.
const scenarios = readFileSync(new URL('../.github/automatizacia/test_zlucovanie.py', import.meta.url), 'utf8');

test('auto-merge refuses failed or running checks, drafts, forks, conflicts and other bases', () => {
  for (const guard of [
    '"draft"', '"fork"', '"iný cieľ"', '"konflikt"', '"neznáma zlúčiteľnosť"',
    '"kontrola beží"', '"kontrola zlyhala"', '"chýba povinná"', '"Cloudflare beží"',
    '"commit status zlyhal"', '"neúplný zoznam súborov"', '"zmena workflowu bez PAT"',
    '"presun z workflowov bez PAT"', '"štítok nezlucovat"',
  ]) {
    assert.ok(scenarios.includes(guard), 'missing guard scenario: ' + guard);
  }
});

test('auto-merge respects outstanding changes-requested reviews', () => {
  assert.ok(scenarios.includes('"žiadosť o zmeny"'));
  assert.ok(scenarios.includes('neskoršie schválenie ruší žiadosť o zmeny'));
  const result = spawnSync('python3', ['.github/automatizacia/test_zlucovanie.py'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
