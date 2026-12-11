'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const huddle = require('../src/core/huddle');

test('roleOpinionTask: includes the role\'s prompt, name, and the task, and tells it not to write code', () => {
  const t = huddle.roleOpinionTask({ name: 'infra', prompt: 'You care about rollout risk.' }, 'Add a cache layer');
  assert.match(t, /You care about rollout risk\./);
  assert.match(t, /"infra"/);
  assert.match(t, /Add a cache layer/);
  assert.match(t, /Do not write or change any code/);
});

test('roleOpinionTask: a missing role falls back gracefully rather than throwing', () => {
  assert.doesNotThrow(() => huddle.roleOpinionTask(null, 'x'));
  assert.match(huddle.roleOpinionTask(null, 'x'), /"reviewer"/);
});

test('clipOpinion: trims and caps long text', () => {
  assert.equal(huddle.clipOpinion('  hi  '), 'hi');
  assert.equal(huddle.clipOpinion('x'.repeat(2000)).length, huddle.MAX_OPINION);
  assert.equal(huddle.clipOpinion(''), '');
  assert.equal(huddle.clipOpinion(undefined), '');
});

test('mergeTask: lists every role\'s clipped opinion against the task, and tells it not to write code', () => {
  const t = huddle.mergeTask('Add a cache layer', [{ name: 'infra', text: 'Watch memory use.' }, { name: 'ux', text: 'Keep latency low.' }]);
  assert.match(t, /Add a cache layer/);
  assert.match(t, /- infra: Watch memory use\./);
  assert.match(t, /- ux: Keep latency low\./);
  assert.match(t, /Do not write or change any code/);
});

test('mergeTask: no opinions (every role call failed) still produces a usable prompt, not an empty list', () => {
  assert.match(huddle.mergeTask('x', []), /nobody had an opinion/);
  assert.match(huddle.mergeTask('x', [{ name: 'a', text: '' }]), /nobody had an opinion/);
});
