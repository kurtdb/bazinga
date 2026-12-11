'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/core/resumesummary');

const ev = (t, kind, text) => ({ t, kind, text });

test('resume summary: empty journal', () => {
  assert.deepEqual(R.summarize({ events: [] }), { empty: true, task: '', status: '', waiting: false, recent: [] });
});

test('resume summary: task comes from the created/agent-started event, prefix stripped', () => {
  assert.equal(R.taskOf([ev(1, 'created', 'claude: fix the login bug')]), 'fix the login bug');
  assert.equal(R.taskOf([ev(1, 'agent-started', 'agent: add tests')]), 'add tests');
  assert.equal(R.taskOf([ev(1, 'idle', 'worked 10s')]), '');
});

test('resume summary: a waiting permission prompt is flagged as waiting on the user', () => {
  const s = R.summarize({ events: [ev(1, 'created', 'claude: x'), ev(2, 'permission-prompt', 'worked 5s')] });
  assert.equal(s.waiting, true);
  assert.equal(s.status, 'waiting on your approval');
});

test('resume summary: a failing guard/workflow-gate result is flagged; a clean one is not', () => {
  const failing = R.summarize({ events: [ev(1, 'guard', '2 blocker(s), 0 warning(s): secrets')] });
  assert.equal(failing.waiting, true);
  assert.match(failing.status, /needs you/);
  const clean = R.summarize({ events: [ev(1, 'guard', 'clean')] });
  assert.equal(clean.waiting, false);
});

test('resume summary: a paused run (time budget) is always flagged as waiting, regardless of the last event', () => {
  const s = R.summarize({ events: [ev(1, 'created', 'claude: x'), ev(2, 'idle', 'worked 5s')], state: { paused: true } });
  assert.equal(s.waiting, true);
  assert.equal(s.status, 'paused (time budget exceeded)');
});

test('resume summary: a fix round in progress names the round number when given', () => {
  const s = R.summarize({ events: [ev(1, 'fix-round', '2 problems left')], state: { round: 3 } });
  assert.equal(s.waiting, false);
  assert.match(s.status, /round 3/);
});

test('resume summary: a run that just started (no activity since) says so plainly, not the raw label text', () => {
  const s = R.summarize({ events: [ev(1, 'created', 'claude: x'), ev(2, 'agent-started', 'my run · Claude')] });
  assert.equal(s.status, 'just started');
  assert.equal(s.waiting, false);
});

test('resume summary: merged/discarded runs report their terminal state, not "waiting"', () => {
  assert.equal(R.summarize({ events: [ev(1, 'merged', 'into main')] }).status, 'merged into main');
  assert.equal(R.summarize({ events: [ev(1, 'discarded')] }).status, 'discarded');
});

test('resume summary: recent events are capped to the last few, oldest dropped', () => {
  const events = [ev(1, 'created', 'claude: x'), ev(2, 'idle', 'a'), ev(3, 'idle', 'b'), ev(4, 'idle', 'c'), ev(5, 'idle', 'd')];
  const recent = R.recentLines(events, { max: 3 });
  assert.deepEqual(recent.map((r) => r.text), ['b', 'c', 'd']);
});

test('resume summary: long text is clipped', () => {
  const long = 'x'.repeat(500);
  const s = R.summarize({ events: [ev(1, 'created', `claude: ${long}`)] });
  assert.ok(s.task.length <= 160);
});
