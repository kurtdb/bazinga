---
name: add-workitem-provider
description: Use whenever asked to add a new work-item source/provider to bazinga (e.g. Linear, GitLab Issues, Trello, a second Jira-like tracker) so the Board and "Pull in a work item…" dialog can pull a ticket straight in as an agent's task. Also use when asked to review or extend the existing three providers (Azure Boards, Jira, GitHub Issues) for consistency. Covers the shared module shape, every wiring point across main.js/app.js/docs/changelog, and the mirrored test file - skipping any of these is the most common way a new provider ships half-wired.
---

# Adding a work-item provider

Bazinga already has three work-item providers: `src/core/workitems.js` (Azure
Boards, via `az boards` CLI), `src/core/jira.js` (Jira, via REST), and
`src/core/githubissues.js` (GitHub Issues, via `gh issue` CLI, piggybacking on
`pr.js`'s existing `gh` dependency). A fourth follows the exact same shape -
this is a mechanical, well-worn pattern, not a design decision. Read all
three existing providers first (`githubissues.js` is the shortest and newest,
so the clearest template) before writing anything.

## Why this shape, not a bespoke one

Every provider is consumed identically by `main.js`'s IPC layer and `app.js`'s
UI - they never branch on provider internals, only on provider *name*. If a
new provider doesn't return the same item shape, every call site that already
handles three providers silently breaks for the fourth. Matching the shape
exactly is what makes the UI/IPC changes additive instead of invasive.

## The module (`src/core/<provider>.js`)

Plain CommonJS, no Electron, mirrors `githubissues.js`:

```js
function target(remote) { /* decide if this provider applies to this repo/remote; null if not */ }
function parseList(stdout) { /* raw list response -> [{ id, title, type, state, assignedTo, tags }] */ }
function parseItem(stdout) { /* raw single-item response -> { id, title, type, state, assignedTo, tags, description, url } */ }
function toTask(item, { max = 6000 } = {}) { /* item -> task prompt text for the agent, shortened with a note if over max */ }
function explain(err) { /* turn a raw CLI/HTTP error into a one-line human explanation (missing CLI, auth failure, not found, etc.) */ }
async function list(root, { scope = 'mine', env, exec } = {}) { /* calls out, parseList()s the result */ }
async function show(root, id, { env, exec } = {}) { /* calls out, parseItem()s the result */ }
async function comment(root, id, text, { env, exec } = {}) { /* posts a comment back */ }
module.exports = { target, parseList, parseItem, toTask, explain, list, show, comment };
```

`target()` is how the app decides *which* provider(s) apply to the current
project without asking the user - for GitHub Issues that's "does the git
remote's host look like github.com", for Jira it's "is a Jira connection
configured". Get this right and the provider picker mostly fills itself in;
get it wrong and users end up manually choosing a provider every time.

Accept an injectable `exec`/transport the way `githubissues.js` takes
`exec = pr.run` - this is what makes the module testable with a fake instead
of a real CLI/network call.

## Wiring checklist

Each of these is small, but a provider that's missing one of them works in
some UI surfaces and silently doesn't in others - go through all of them, not
just the one surface you happened to test:

- **`src/main/main.js`** - the `workitems:providers`, `workitems:list`,
  `workitems:show`, `workitems:comment` IPC handlers. `providers` must
  compute and return your provider's availability flag (named after the
  provider, e.g. `github`/`jira`); `list`/`show`/`comment` need a new
  `o.provider === '<name>'` branch calling into your module.
- **`src/renderer/app.js`** - several independent spots, all of which need
  the new provider added or they'll silently fall back to an existing one:
  - the provider-detection default/priority logic in both `openBoard()` and
    `openWorkItems()`
  - the provider `<select>` options in both the Board view and the
    "Pull in a work item…" modal
  - ref formatting (how an item's id is displayed/inserted, e.g. `AB#123` vs
    `#123`) - check for a shared helper before adding a new branch
  - status/note text that names the CLI/auth mechanism per provider (so a
    user sees *why* nothing loaded, not just an empty list)
  - the command-palette entry text and any button title that lists the
    provider names - these are prose, easy to forget, and `grep` for the
    other providers' names to find every instance
- **`docs/DOCUMENTATION.md`** - a new paragraph for the provider, placed next
  to the existing provider paragraphs, describing what it needs (CLI/auth)
  and what it can't do yet. Also check nearby paragraphs (e.g. "Work items
  from Azure Boards…") for stale "X is not built yet" language that now
  needs updating to mention your new provider instead.
- **`CHANGELOG.md`** - one `## Unreleased` bullet in this project's existing
  detailed/technical style (see recent entries), naming the new file and the
  mechanism, and calling out anything deliberately out of scope.
- **`test/<provider>.test.js`** - mirror `test/githubissues.test.js`:
  `target`, `parseList`, `parseItem`+`toTask`, `explain`, and `list`/`show`/
  `comment` driven through a fake `exec` that records its call args. When
  asserting on a fake exec's call arguments, double check the index you're
  reading against what the real call actually passes (an off-by-one here is
  the easiest bug to introduce and the easiest to miss, since the test still
  runs - it just asserts the wrong thing).

## Explicit scope boundaries

State deliberately-skipped functionality in both the CHANGELOG bullet and
the docs paragraph rather than leaving it to be discovered later - e.g.
GitHub Issues intentionally excludes pulling in an open PR's review feedback,
because that needs checking out the PR's branch rather than a fresh worktree
off main (a genuinely different mechanism, not just more code).

## Before calling it done

Run the full suite and lint (`npm test`, `npm run lint`) - a new provider
with a matching shape should introduce zero regressions elsewhere, since
every existing call site only branches on provider name.
