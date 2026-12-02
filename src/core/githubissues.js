'use strict';
/**
 * Work items from GitHub Issues, to hand to an agent as its task (via `gh issue`; nothing is written back
 * except an explicit comment). Mirrors workitems.js (Azure Boards), but needs no separate connection: the
 * `gh` CLI is already a hard dependency (pr.js uses it for `gh pr create`) and reads auth from `gh auth login`.
 */
const pr = require('./pr');

const STATE = { OPEN: 'Open', CLOSED: 'Closed' };

/** GitHub Issues only works off the repo's own GitHub origin remote - there is no cross-repo config like workitems.js's { orgUrl, project }. */
function target(remote) {
  if (remote && remote.host === 'github') return { owner: remote.owner, repo: remote.repo };
  return null;
}

const names = (arr, key) => (Array.isArray(arr) ? arr : []).map((x) => x && x[key]).filter(Boolean);

/** `gh issue list --json ...` -> [{ id, title, type, state, assignedTo, tags }] */
function parseList(stdout) {
  let j;
  try { j = JSON.parse(String(stdout || '').trim() || '[]'); } catch { throw new Error('Could not read the issues (unexpected output from gh).'); }
  return (Array.isArray(j) ? j : []).map((it) => ({
    id: Number(it && it.number), title: String((it && it.title) || ''), type: 'Issue', state: STATE[it && it.state] || String((it && it.state) || ''),
    assignedTo: names(it && it.assignees, 'login').join(', '), tags: names(it && it.labels, 'name').join(' '),
  })).filter((w) => Number.isInteger(w.id) && w.id > 0);
}

/** `gh issue view --json ...` -> the parts an agent needs. The body is already plain markdown text - no HTML/ADF conversion needed. */
function parseItem(stdout) {
  let j;
  try { j = JSON.parse(String(stdout || '').trim() || 'null'); } catch { throw new Error('Could not read the issue (unexpected output from gh).'); }
  if (!j || !j.number) throw new Error('That issue was not found.');
  return {
    id: Number(j.number), title: String(j.title || ''), type: 'Issue', state: STATE[j.state] || String(j.state || ''),
    assignedTo: names(j.assignees, 'login').join(', '), tags: names(j.labels, 'name').join(' '),
    description: String(j.body || '').replace(/\r/g, '').trim(), url: j.url || null,
  };
}

/** The text that becomes a workflow's input or an agent's task. #id is GitHub's own cross-reference syntax, so a PR body can "Closes #id". */
function toTask(item, { max = 6000 } = {}) {
  const parts = [`Issue #${item.id}: ${item.title}`];
  if (item.description) parts.push(item.description);
  const text = parts.join('\n\n');
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}\n[…shortened; the full text is on GitHub${item.url ? `: ${item.url}` : ''}]` : text;
}

/** A readable reason for the failures people actually hit. */
function explain(err) {
  if (err && err.code === 'ENOENT') return '"gh" is not installed. Install the GitHub CLI (https://cli.github.com), then run: gh auth login';
  const msg = String((err && (err.stderr || err.stdout || err.message)) || err || '').trim();
  if (/gh auth login|not logged into|authentication required|bad credentials|401|403/i.test(msg)) return 'Not signed in to GitHub. Run: gh auth login and try again.';
  if (/could not determine|no git remotes|not a git repository/i.test(msg)) return 'No GitHub repository found for this folder.';
  return msg.split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 240) || 'gh failed.';
}

/** scope: 'mine' (assigned to me) or 'sprint' (GitHub has no sprints - read as "everybody's open issues"). */
async function list(root, { scope = 'mine', env, exec = pr.run } = {}) {
  const remote = await pr.remoteInfo(root);
  const t = target(remote);
  if (!t) return { error: 'No GitHub repository found. The origin remote is not on github.com.' };
  const args = ['issue', 'list', '--state', 'open', '--json', 'number,title,state,labels,assignees', '--limit', '50'];
  if (scope !== 'sprint') args.push('--assignee', '@me');
  try {
    const { stdout } = await exec('gh', args, { cwd: root, env });
    return { items: parseList(stdout), owner: t.owner, repo: t.repo };
  } catch (err) { return { error: explain(err) }; }
}

async function show(root, id, { env, exec = pr.run } = {}) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return { error: 'Not an issue number.' };
  const remote = await pr.remoteInfo(root);
  const t = target(remote);
  if (!t) return { error: 'No GitHub repository found for this repository.' };
  try {
    const { stdout } = await exec('gh', ['issue', 'view', String(n), '--json', 'number,title,body,state,labels,assignees,url'], { cwd: root, env });
    const item = parseItem(stdout);
    return { item, text: toTask(item) };
  } catch (err) { return { error: err && err.message && /not found|unexpected output/.test(err.message) ? err.message : explain(err) }; }
}

/** Adds a comment to an issue (`gh issue comment`). Only called when the person asked for it. */
async function comment(root, id, text, { env, exec = pr.run } = {}) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return { error: 'Not an issue number.' };
  const t = String(text || '').replace(/\r/g, '').trim().slice(0, 4000);
  if (!t) return { error: 'Nothing to post.' };
  const remote = await pr.remoteInfo(root);
  const tg = target(remote);
  if (!tg) return { error: 'No GitHub repository found for this repository.' };
  try {
    await exec('gh', ['issue', 'comment', String(n), '--body', t], { cwd: root, env });
    return { ok: true };
  } catch (err) { return { error: explain(err) }; }
}

module.exports = { target, parseList, parseItem, toTask, explain, list, show, comment };
