import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('validation has a verify job triggered for pull requests', () => {
  const workflow = read('.github/workflows/validate.yml');
  assert.match(workflow, /^  pull_request:\s*$/m);
  assert.match(workflow, /^  verify:\s*$/m);
  assert.match(workflow, /- run: npm test/);
  assert.match(workflow, /- run: npm run build/);
});


test('direct pushes to main run the same verify job for detection, not prevention', () => {
  const workflow = read('.github/workflows/validate.yml');
  const pushTrigger = workflow.match(/^  push:\n    branches: \[([^\]]+)\]/m);
  assert.ok(pushTrigger, 'validation must define an explicit push branch list');
  const branches = pushTrigger[1].split(',').map(branch => branch.trim());
  assert.ok(branches.includes('main'), 'main pushes must run validation');
  assert.ok(branches.includes('release/v1.0-platform'), 'existing release validation must remain');
  assert.match(workflow, /^  pull_request:\s*$/m);
  assert.match(workflow, /^  verify:\s*$/m);
  assert.match(workflow, /- run: npm test/);
  assert.match(workflow, /- run: npm run build/);
});

test('PR validation has least-privilege token and no persisted checkout credentials', () => {
  const workflow = read('.github/workflows/validate.yml');
  assert.match(workflow, /^permissions:\n  contents: read$/m);
  assert.match(workflow, /- uses: actions\/checkout@v5\n        with:\n          persist-credentials: false/);
  assert.doesNotMatch(workflow, /^\s*pull_request_target:/m);
});

test('PR validation uses Node 24 compatible official Actions', () => {
  const workflow = read('.github/workflows/validate.yml');
  assert.ok(workflow.includes('runs-on: ubuntu-24.04'));
  assert.ok(workflow.includes('- uses: actions/checkout@v5'));
  assert.ok(workflow.includes('- uses: actions/setup-node@v5'));
  assert.ok(workflow.includes('- uses: actions/upload-artifact@v6'));
  assert.ok(workflow.includes("node-version: '22'"));
  for (const outdated of ['actions/checkout@v4', 'actions/setup-node@v4', 'actions/upload-artifact@v4']) {
    assert.ok(!workflow.includes('- uses: ' + outdated), 'outdated action: ' + outdated);
  }
});

// Jednotný štandard všetkých webov (.github/AUTOMATIZACIA.md), schválený vlastníkom 13. 12. 2026:
// pravidlá zlučovania sú v .github/automatizacia/zlucovanie.py a ich scenáre v test_zlucovanie.py.
test('auto-merge runs the shared merge policy after validation', () => {
  const workflow = read('.github/workflows/auto-merge.yml');
  assert.match(workflow, /workflow_run:/);
  assert.match(workflow, /workflows: \["Validate VSETKO24"/);
  assert.match(workflow, /types: \[completed\]/);
  assert.match(workflow, /POVINNE_KONTROLY: "verify"/);
  assert.match(workflow, /run: python3 \.github\/automatizacia\/zlucovanie\.py/);
  assert.match(workflow, /ref: main\n          persist-credentials: false/);
  assert.doesNotMatch(workflow, /pull_request_target:/);
});

test('shared merge policy squashes only the checked head SHA of same-repo, non-draft PRs', () => {
  const policy = read('.github/automatizacia/zlucovanie.py');
  assert.ok(policy.includes('"merge_method=squash"'));
  assert.ok(policy.includes('f"sha={sha}"'));
  assert.ok(policy.includes('if pr["draft"]'));
  assert.ok(policy.includes('!= REPO'));
  assert.ok(policy.includes('detail.get("mergeable") is not True'));
  assert.ok(policy.includes('CHANGES_REQUESTED'));
  assert.ok(policy.includes('.github/workflows/'));
});

test('shared merge policy scenario tests pass', () => {
  const result = spawnSync('python3', ['.github/automatizacia/test_zlucovanie.py'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
