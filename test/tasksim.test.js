'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { similarTasks } = require('../src/core/tasksim');

test('similarTasks: flags another run whose task shares most of its significant words', () => {
  const others = [
    { id: 'a', name: 'alpha', task: 'Refactor the retry logic in toolproxy.js to handle ECONNRESET cleanly' },
    { id: 'b', name: 'beta', task: 'Write unit tests for the billing invoice export' },
  ];
  const hits = similarTasks('Refactor the retry logic inside toolproxy.js so ECONNRESET is handled cleanly', others);
  assert.deepStrictEqual(hits.map((h) => h.id), ['a']);
  assert.ok(hits[0].score > 0.3 && hits[0].score <= 1);
});

test('similarTasks: unrelated tasks are not flagged', () => {
  const others = [{ id: 'a', name: 'alpha', task: 'Write unit tests for the billing invoice export' }];
  assert.deepStrictEqual(similarTasks('Fix a crash in the PDF viewer when the file is empty', others), []);
});

test('similarTasks: too little text on either side never matches', () => {
  const others = [{ id: 'a', name: 'alpha', task: 'ok' }];
  assert.deepStrictEqual(similarTasks('fix the bug in the parser module today', others), []);
  assert.deepStrictEqual(similarTasks('ok', [{ id: 'a', task: 'fix the bug in the parser module today' }]), []);
});

test('similarTasks: empty text or no other runs returns empty, never throws', () => {
  assert.deepStrictEqual(similarTasks('', []), []);
  assert.deepStrictEqual(similarTasks('fix the bug in the parser module today', []), []);
  assert.deepStrictEqual(similarTasks('fix the bug in the parser module today', null), []);
});

test('similarTasks: respects threshold and limit, ranks closest match first', () => {
  const others = [
    { id: 'weak', task: 'update the parser module configuration file today please' },
    { id: 'strong', task: 'fix the bug in the parser module today, it crashes on empty input' },
  ];
  const hits = similarTasks('fix the bug in the parser module today', others, { threshold: 0.5, limit: 1 });
  assert.deepStrictEqual(hits.map((h) => h.id), ['strong']);
});
