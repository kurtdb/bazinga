'use strict';
/**
 * "Where was I": a short recap for one run, shown when switching back to its terminal tab after being away from
 * it for a while. Pure: given that run's own journal events (oldest first) and its current fix-loop state, it
 * answers three things a person needs to regain context - what the task was, what last happened, and whether
 * anything is waiting on them - without making them re-scroll the terminal or open the full journal.
 *
 * Unlike awaysummary.js (which scans every run in the repo to notice which ones changed since the app was last
 * looked at), this looks at a single run's own timeline to reconstruct what the user was in the middle of. The
 * two deliberately share the same "is this gate/guard result actually failing" rule (`failing`, from
 * awaysummary.js) rather than each guessing at it separately.
 */
const { failing } = require('./awaysummary');

const MAX_LINE = 160;
const MAX_RECENT = 3;
const clip = (s) => String(s || '').slice(0, MAX_LINE);

/** The task text from the run's own `created`/`agent-started` journal event, with the "agent: " prefix stripped. */
function taskOf(events) {
  const created = events.find((e) => e.kind === 'created' || e.kind === 'agent-started');
  if (!created) return '';
  return clip(created.text || '').replace(/^[^:]*:\s*/, '');
}

/** One line describing where things stand right now, and whether that's something the user needs to act on. */
function statusOf(events, state = {}) {
  if (state.paused) return { text: 'paused (time budget exceeded)', waiting: true };
  const last = events[events.length - 1];
  if (!last) return { text: 'no activity yet', waiting: false };
  if (last.kind === 'agent-started') return { text: 'just started', waiting: false };
  if (last.kind === 'permission-prompt') return { text: 'waiting on your approval', waiting: true };
  if ((last.kind === 'guard' || last.kind === 'workflow-gate') && failing(last.text)) return { text: `needs you - ${clip(last.text)}`, waiting: true };
  if (last.kind === 'fix-round') return { text: `fixing${state.round ? ` (round ${state.round})` : ''} - ${clip(last.text)}`, waiting: false };
  if (last.kind === 'merged') return { text: `merged ${clip(last.text)}`, waiting: false };
  if (last.kind === 'discarded') return { text: 'discarded', waiting: false };
  if (last.kind === 'idle') return { text: `idle - ${clip(last.text)}`, waiting: false };
  if (last.kind === 'escalated') return { text: clip(last.text), waiting: false };
  return { text: clip(last.text || last.kind), waiting: false };
}

/** The last few events, oldest-first-trimmed, for a "here's what happened" tail - not the whole journal. */
function recentLines(events, { max = MAX_RECENT } = {}) {
  return events.slice(-max).map((e) => ({ t: e.t, kind: e.kind, text: clip(e.text || '') }));
}

function summarize({ events = [], state = {} } = {}) {
  if (!events.length) return { empty: true, task: '', status: '', waiting: false, recent: [] };
  const status = statusOf(events, state);
  return { empty: false, task: taskOf(events), status: status.text, waiting: status.waiting, recent: recentLines(events) };
}

module.exports = { summarize, taskOf, statusOf, recentLines };
