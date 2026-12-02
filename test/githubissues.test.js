'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const G = require('../src/core/githubissues');
const pr = require('../src/core/pr');

const repo = (remote) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bz-gh-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  if (remote) execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: root });
  return root;
};
const GH = 'https://github.com/acme/webapp.git';

test('target: the GitHub origin remote, else nothing - no cross-repo config like Azure/Jira', () => {
  assert.deepEqual(G.target(pr.parseRemote(GH)), { owner: 'acme', repo: 'webapp' });
  assert.equal(G.target({ host: 'azure' }), null);
  assert.equal(G.target(null), null);
});

test('parseList: gh issue list --json output', () => {
  const out = JSON.stringify([
    { number: 12, title: 'Add VAT field', state: 'OPEN', assignees: [{ login: 'kurtdb' }], labels: [{ name: 'billing' }, { name: 'api' }] },
    { number: 13, title: 'Crash on save', state: 'CLOSED' },
    { title: 'no number' },
  ]);
  const l = G.parseList(out);
  assert.equal(l.length, 2);
  assert.deepEqual(l[0], { id: 12, title: 'Add VAT field', type: 'Issue', state: 'Open', assignedTo: 'kurtdb', tags: 'billing api' });
  assert.equal(l[1].state, 'Closed'); assert.equal(l[1].assignedTo, '');
  assert.deepEqual(G.parseList(''), []);
  assert.throws(() => G.parseList('Traceback...'), /unexpected output/);
});

test('parseItem + toTask: the text an agent gets, with #id so the pull request links back', () => {
  const out = JSON.stringify({ number: 12, title: 'Add VAT field', state: 'OPEN', body: 'Users can enter a VAT number.\r\n\r\nFormat: BE0123.456.789', url: 'https://github.com/acme/webapp/issues/12' });
  const item = G.parseItem(out);
  assert.equal(item.url, 'https://github.com/acme/webapp/issues/12');
  assert.equal(item.description, 'Users can enter a VAT number.\n\nFormat: BE0123.456.789');
  const text = G.toTask(item);
  assert.equal(text, 'Issue #12: Add VAT field\n\nUsers can enter a VAT number.\n\nFormat: BE0123.456.789');
  const long = G.toTask({ id: 1, title: 't', description: 'word '.repeat(5000), url: 'u' }, { max: 200 });
  assert.ok(long.length < 400 && /shortened/.test(long));
  assert.throws(() => G.parseItem('null'), /not found/);
});

test('explain: the failures people actually hit get one clear instruction', () => {
  assert.match(G.explain({ code: 'ENOENT' }), /GitHub CLI/);
  assert.match(G.explain({ stderr: 'To get started with GitHub CLI, please run: gh auth login' }), /gh auth login/);
  assert.match(G.explain({ stderr: 'HTTP 401: Bad credentials' }), /Not signed in/);
  assert.equal(G.explain({ stderr: 'something\nelse broke' }), 'something else broke');
});

test('list / show / comment: run gh issue with no shell, argument by argument (fake gh)', async () => {
  const root = repo(GH);
  const calls = [];
  const exec = async (bin, args) => {
    calls.push([bin, args]);
    if (args[1] === 'list') return { stdout: JSON.stringify([{ number: 12, title: 'T', state: 'OPEN' }]) };
    if (args[1] === 'view') return { stdout: JSON.stringify({ number: 12, title: 'T', state: 'OPEN', body: 'd' }) };
    return { stdout: '' };
  };
  const l = await G.list(root, { scope: 'mine', exec });
  assert.equal(l.items[0].id, 12);
  assert.deepEqual(calls[0][1].slice(0, 2), ['issue', 'list']);
  assert.ok(calls[0][1].includes('--assignee') && calls[0][1].includes('@me'));
  const sprint = await G.list(root, { scope: 'sprint', exec });
  assert.equal(sprint.items.length, 1);
  assert.ok(!calls[1][1].includes('--assignee'), 'sprint scope: everybody, no --assignee filter');

  const s = await G.show(root, '12', { exec });
  assert.match(s.text, /Issue #12: T\n\nd/);
  assert.equal(calls[2][1][1], 'view'); assert.equal(calls[2][1][2], '12');
  assert.match((await G.show(root, '12; rm -rf', { exec })).error, /Not an issue number/);
  assert.match((await G.show(root, '-1', { exec })).error, /Not an issue number/);

  assert.deepEqual(await G.comment(root, '12', 'Done: all steps passed', { exec }), { ok: true });
  assert.deepEqual(calls[3], ['gh', ['issue', 'comment', '12', '--body', 'Done: all steps passed']]);
  assert.match((await G.comment(root, '12; rm', 'x', { exec })).error, /Not an issue number/);
  assert.match((await G.comment(root, '12', '   ', { exec })).error, /Nothing to post/);

  // errors become sentences
  assert.match((await G.list(root, { exec: async () => { const e = new Error('x'); e.code = 'ENOENT'; throw e; } })).error, /GitHub CLI/);
  assert.match((await G.list(repo('https://dev.azure.com/acme/Shop/_git/web'), { exec })).error, /No GitHub repository/);
});
