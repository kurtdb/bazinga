'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const journal = require('../src/core/journal');
const conversation = require('../src/core/conversation');

test('collect: pulls only delegated/delegated-result events across every run journal in the dir, tagged with runId, oldest first', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conv-'));
  journal.append(dir, 'run-a', { t: 1000, kind: 'delegated', text: 'Asked Reviewer to: look at the diff', data: { tool: 'delegate', agent: 'Reviewer' } });
  journal.append(dir, 'run-a', { t: 3000, kind: 'commit-snapshot', text: 'irrelevant to the chat view' });
  journal.append(dir, 'run-b', { t: 2000, kind: 'delegated-result', text: 'Looks good, two nits.', data: { tool: 'delegate', agent: 'Reviewer', subRunId: 'run-c' } });
  journal.append(dir, 'run-b', { t: 500, kind: 'merged', text: 'into main' });
  journal.append(dir, 'run-c', { t: 1500, kind: 'delegated', text: 'Asked Tester to (fire-and-forget): add coverage' });

  const items = conversation.collect(dir);
  assert.deepStrictEqual(items.map((i) => i.runId), ['run-a', 'run-c', 'run-b']);
  assert.deepStrictEqual(items.map((i) => i.kind), ['delegated', 'delegated', 'delegated-result']);
  assert.strictEqual(items[2].data.agent, 'Reviewer');
  assert.strictEqual(items[2].data.subRunId, 'run-c');

  fs.rmSync(dir, { recursive: true, force: true });
});

test('collect: an empty or missing directory is just an empty list, not a throw', () => {
  assert.deepStrictEqual(conversation.collect(path.join(os.tmpdir(), 'conv-does-not-exist-xyz')), []);
});
