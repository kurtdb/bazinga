'use strict';
/**
 * Prompt text for a workflow huddle step (see workflow.js's `kind: huddle`): a handful of small,
 * role-prompted agents each give one short, independent opinion on the step's task, then one more
 * call merges those opinions into a single brief that a downstream build step can use via {previous}.
 *
 * Deliberately not real multi-turn debate between the role agents - each role answers once, in
 * parallel, with no visibility into the others' answers; only the merge call sees all of them. That's
 * a simpler, more bounded shape than genuine back-and-forth, traded off against capturing less of
 * what a real discussion would surface.
 */
const MAX_OPINION = 1200;

/** The prompt sent to one role's agent call. */
function roleOpinionTask(role, task) {
  const name = (role && role.name) || 'reviewer';
  const prompt = (role && role.prompt) || '';
  return `${prompt}\n\nTask under discussion: ${String(task || '').trim()}\n\nGive a short opinion (3-6 sentences) on this task from your perspective as "${name}". Do not write or change any code - this is a discussion, not an implementation step.`;
}

/** A captured terminal opinion, capped before it goes into the merge prompt. */
function clipOpinion(text) {
  return String(text || '').trim().slice(0, MAX_OPINION);
}

/** The prompt for the one call that merges every role's opinion into a single brief. */
function mergeTask(task, opinions) {
  const list = (opinions || []).filter((o) => o && clipOpinion(o.text)).map((o) => `- ${o.name}: ${clipOpinion(o.text)}`).join('\n');
  const notes = list || '(nobody had an opinion to add)';
  return `Several engineers were asked for their opinion on this task, each from a different perspective:\n\nTask: ${String(task || '').trim()}\n\nTheir notes:\n${notes}\n\nWrite one merged, actionable brief for the engineer who will implement this task, incorporating the important points above. Under 300 words. Do not write or change any code.`;
}

module.exports = { MAX_OPINION, roleOpinionTask, clipOpinion, mergeTask };
