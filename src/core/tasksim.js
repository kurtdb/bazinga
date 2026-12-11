'use strict';
/**
 * A cheap heads-up for "New agent run": does this task's text look like it's already being worked on by another
 * active run? Deliberately simple - significant-word overlap, not semantic similarity - so the result is easy to
 * see and trust, same philosophy as scorecard.js's kindOf() for task text. Pure (no node modules), so the window
 * loads this file directly (no IPC round-trip needed) and the tests load it the same way.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.BazingaTaskSim = factory();
}(typeof self !== 'undefined' ? self : this, () => {
  const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'on', 'for', 'with', 'is', 'are', 'be',
    'this', 'that', 'it', 'its', 'as', 'at', 'by', 'from', 'into', 'your', 'you', 'we', 'our', 'their', 'then',
    'than', 'but', 'not', 'no', 'do', 'does', 'did', 'will', 'would', 'can', 'could', 'should', 'must', 'if',
    'so', 'when', 'where', 'what', 'which', 'who', 'how', 'also', 'just', 'only', 'very', 'more', 'most',
    'make', 'made', 'get', 'gets', 'got', 'use', 'used', 'using', 'all', 'some', 'each', 'other', 'these', 'those']);

  const words = (text) => String(text || '').toLowerCase().match(/[a-z0-9]+/g) || [];
  const significantWords = (text) => new Set(words(text).filter((w) => w.length > 2 && !STOP.has(w)));

  /**
   * `text`: the task being drafted. `others`: [{ ...whatever, task }] of other active runs. Returns the entries
   * of `others` whose task shares enough significant words with `text` (Jaccard overlap >= threshold), most
   * similar first, each with a `score` (0..1) added. Too little text on either side (fewer than 3 significant
   * words) never matches - not enough signal to say anything either way.
   */
  function similarTasks(text, others, { threshold = 0.3, limit = 3 } = {}) {
    const a = significantWords(text);
    if (a.size < 3) return [];
    const scored = [];
    for (const o of others || []) {
      const b = significantWords(o && o.task);
      if (b.size < 3) continue;
      let shared = 0; for (const w of a) if (b.has(w)) shared++;
      const union = a.size + b.size - shared;
      const score = union ? shared / union : 0;
      if (score >= threshold) scored.push({ ...o, score });
    }
    scored.sort((x, y) => y.score - x.score);
    return scored.slice(0, Math.max(0, limit));
  }

  return { similarTasks };
}));
