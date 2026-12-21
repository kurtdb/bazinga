'use strict';
/**
 * Pulls the agent-to-agent handoffs (start_run/delegate asks and their results) out of every run's
 * journal in one project, across runs that are still active and ones already merged or discarded -
 * journal files outlive the worktree, so this is the only place that history still exists.
 */
const journal = require('./journal');

const KINDS = new Set(['delegated', 'delegated-result']);

function collect(dir) {
  const items = [];
  for (const id of journal.listIds(dir)) {
    for (const e of journal.read(dir, id)) if (KINDS.has(e.kind)) items.push({ ...e, runId: id });
  }
  return items.sort((a, b) => a.t - b.t);
}

module.exports = { collect, KINDS };
