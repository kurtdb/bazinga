---
name: cut-bazinga-release
description: Use whenever asked to cut/ship a new bazinga version, bump the version number, or trigger a release build - "release 0.4.0", "cut a new version", "ship this as a release", "tag and release". Covers the exact bump/sync/tag/push/verify sequence, including a package-lock.json desync bug this has hit before (stale license/version field after a metadata-only package.json change) and how to confirm the tag push actually triggered the full binary-build-and-release pipeline rather than just an ordinary CI run.
---

# Cutting a bazinga release

A release is a tag push (`vX.Y.Z`) to the repo this is running in. That tag
push is what `.github/workflows/build.yml` watches for (`tags: ['v*']`) to
run the full multi-platform build and auto-publish a GitHub Release via
`softprops/action-gh-release@v2` - a plain commit to `main` only runs the
test/lint matrix, no binaries, no Release. Everything below exists to get
that tag pushed correctly and to confirm the right pipeline actually ran.

## When a release is (and isn't) warranted

Before bumping anything, judge whether the pending changes are actually
release-worthy: real functional changes (new features, bug fixes) warrant a
version bump; metadata-only changes (README wording, repo description/
topics, license file) don't. If in doubt, ask rather than assume - a
metadata-only release is easy to tell from functional changes by scanning
the diff, but the bump/tag/push sequence is annoying to walk back once
pushed (tags and GitHub Releases are public and semi-permanent).

## The sequence

1. **Bump `package.json`**:
   ```
   npm version X.Y.Z --no-git-tag-version --allow-same-version
   ```
   `--no-git-tag-version` matters - don't let `npm version` create its own
   commit/tag, since the CHANGELOG and lockfile need to go in the same
   commit.

2. **Sync `package-lock.json`**:
   ```
   npm install --package-lock-only
   ```
   Then **read the diff**, don't just trust it ran. It should touch only the
   root `"version"` field and the `packages[""]` entry's `"version"`/
   `"license"` fields - no dependency-tree churn. This step exists because of
   a real bug: after an earlier commit changed `package.json`'s license to
   MIT, `package-lock.json`'s own `"license"` field was left behind still
   saying `UNLICENSED`, undetected until explicitly diffed. Same risk
   applies to the version field on every bump - check it every time, not
   just when license changes.

3. **Check `CHANGELOG.md`'s `## Unreleased` section** reads accurately for
   what's about to ship - this project doesn't use per-version headers (just
   `Unreleased`/`Earlier`), so there's no changelog reorganization to do, but
   do confirm nothing stale or half-written is sitting at the top.

4. **Commit** the version bump (package.json + package-lock.json + any
   trailing changelog/doc fixes), using the project's usual commit style.

5. **Tag and push**:
   ```
   git tag vX.Y.Z
   git push origin main
   git push origin vX.Y.Z
   ```
   Push the commit and the tag as two explicit steps (or `--follow-tags`) -
   don't rely on a plain `git push` to carry the tag along.

6. **Verify both CI runs succeeded**:
   ```
   gh run list --limit 2
   ```
   Expect two rows: one for the plain `main` branch push, one for the
   `vX.Y.Z` tag push, both `completed`/`success`. The tag-push row is the one
   that builds binaries and publishes the Release - if only the `main` row
   shows up, the tag push didn't register as a separate trigger and needs
   investigating before telling the user the release shipped. If either row
   shows `failure`, don't report success - go look at the run's logs.

## After a successful release

Report which specific thing was verified (both rows `completed`/`success`,
tag name, and that the tag-triggered run is the one with the binaries/
Release) rather than just "it worked" - the whole point of step 6 is that
"the push succeeded" and "the release actually built" are different claims.
