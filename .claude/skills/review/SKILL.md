---
name: review
description: Block C of the harness workflow. Reviews a finished change at its handed-off commit with the red-team, triages findings and comments, and brings one report to the owner (gate G2). The main session runs it when the forked build returns, unless the plan names an owner step first; the owner can also start it with /review <issue>.
argument-hint: <issue-number>
---

# Review: Block C (gate G2)

Issue: `$ARGUMENTS`. This runs in the session that started the forked build, on Opus, never in the fork itself (D22, D27). If the owner said to hold the review, wait for their word.

## 1. Check the input (refuse on failure)

- **First, if PR monitoring (Auto-fix) is on for the PR, turn it off** with `set_monitor` (Auto-fix off), before anything else. A push after the handoff would move the head this review checks. Turn it off again after each push of yours and before the ready-to-merge note (D26).
- **Clear first when the owner's rounds filled this session (D28):** their step before the review went to a second round, or they pasted a full log. Write into the handoff what is only in the conversation (their results, decisions and scope changes since G1), say to run `/clear`, then `/review <n>`, and stop. Otherwise review here, whatever the size. An Epic close never clears first.
- **Both tiers:**
  - Read `.harness/work/<n>/handoff.md`. On another machine, read the handoff comment on the issue instead, and save it to that path.
  - Run `node .claude/scripts/handoff-check.cjs .harness/work/<n>/handoff.md --verify-head`.
  - Exit 1 (invalid), 3 (BLOCKED, or the PR head moved) or 2 (error): stop and report why. Don't review a moving target.

If the handoff passes but is too thin to triage against, read the PR's commit log with `git log --stat` yourself, not the diff: the red-team reads the diff. Note in the G2 report what the handoff lacked.

## 2. Red-team

Brief the `red-team` in the background with:

- **Goal:** the issue, the plan's acceptance criteria, and its invariants. Name any rule the plan wrote or reworded, so each item it governs is checked against it.
- **Target:** the PR **and the SHA** from the handoff.
- **Constraints:** the plan's "Out of scope", the docs it expected to change, and the docs the handoff lists as flagged but left unchanged: check each against the code (D27).
- **Error-handling lens,** when the change touches error handling, validation or fallbacks: hunt silent failures too. Empty or broad catches, errors logged and then ignored, a default or success returned on failure, and errors that reach the user without saying what went wrong.

**UI check (D26),** when the plan has a UI sub-phase: brief the `ui-check` agent in the background too, with each UI sub-phase's check and the criteria it serves, the scope the plan names (pages, platforms, widths, font scales), the SHA, the throwaway data the plan names, and the run's image total: 3 for each `Check:` line, or fewer (D28). A failed check is a finding in the G2 table. Tell the owner about any file it reports outside its scratch area.

Don't read the full diff yourself; it goes to the red-team.

Meanwhile, collect review comments on the PR: `gh pr view <pr> --comments`, and inline comments via `gh api repos/{owner}/{repo}/pulls/<pr>/comments`.

## 3. Triage

For each finding, each comment and each result of the owner's own step, answer three questions:

- Can it be reached in this project today?
- Does it genuinely affect the people who use it?
- Is the cost of the fix justified?

Recommend **fix** or **decline**, with the reason, and name what would make a declined finding real. Verify a claim before relying on it.

**Source** names what found each one: `red-team`, `red-team (error lens)`, `ui-check`, `owner step` or `PR comment`. The run records (`Evidence/research/` in ProdHarnessConfig) count by it.

## 4. G2 report (one message; the owner decides everything in one reply)

```
## G2: #<n> · PR <url> · reviewed SHA <sha> · CI on <sha>: <status>
### Findings and comments
| # | Source | Finding | Priority | Blocking | Recommendation |
### Acceptance criteria
- [x]/[ ] … · Not verifiable here: …
### Docs
<docs diff summary; the flagged docs left unchanged>
### Optional owner steps
<e.g. a local MAUI run; CI's build is the required check; the UI screenshots in .harness/work/<n>/ui/>
### Decisions for you
1. <a finding's decision, under that finding's number>
A. <any other: drafted wording, a follow-up issue, an item only the owner can change. A proposed rule, ADR or skill wording is quoted in full inside its decision (D27)>
```

**Every open decision is under "Decisions for you", once (D28):** a finding's under the finding's number, any other under a letter, so one reply answers them all ("1, 2 fix; 3 decline; A yes"). Ask nothing anywhere else in the report.

**A blocking finding** (security, data integrity, correctness) **can't go to a follow-up issue** unless the owner explicitly accepts it. Record that acceptance in the report.

**A doc line left stale** is named for the owner or for the Epic's close (its knowledge audit). `/close` has no docs step outside an Epic close: never leave a line for it (D28).

## 5. After the owner decides

1. **Decide where each approved item goes before building any of them (D28):**
   - **Here, in this session:** doc and rule text (an approved rewording is committed in this PR, word for word), code fixes of a few lines in one or two files that answer a finding, and anything the owner explicitly asks to keep here; the report then says so.
   - **Through the builder:** multi-file code fixes, and any new scope the owner adds, whatever its size.
2. **Fixes made here** go in one commit: `fix: <summary> (#<n>)`. When it has code, stage it and run `node .claude/scripts/stale-docs.cjs --staged` first, and fix each doc it makes wrong. Push, and go on without waiting for CI. Don't rewrite the handoff: the ready note states the head (D28).
3. **Fixes for the builder:** append `### <k>. G2 fixes` to `.harness/work/<n>/plan.md`, with `- Files:`, `- Change:` and `- Check:`. If that takes the plan over 20,000 characters, condense the done sub-phases to their commits and the plan comment's link, without asking (D27). Validate it with `handoff-check.cjs … --plan`. Rename `handoff.md` to `handoff-<k>.md`, so the finish guard waits for a new one. Then invoke the `build` skill with `<n> amend`. It builds on the forked Sonnet builder, pushes, waits for CI and writes the handoff for the new head. Check that handoff with `--verify-head`, as in step 1.
4. **Narrow re-review,** beside CI (D28): brief the `red-team` with the previous findings, the new SHA and the changed lines only.
   - **It runs** after `build <n> amend`, and after a code fix made here for a finding that scored 7 or more, is blocking, or has no score (a failed UI check, the owner's own check).
   - **It doesn't** when every code fix made here answers a finding scored 6 or under and none is blocking, or when there was only doc and rule text. The owner can always ask for one.
   - **`ui-check` re-runs narrow in two cases only:** after `build <n> amend` on a UI run, and after a fix made here to a failure it found that a user can see now. Brief it on the criteria and pages the fixes touch, and on the flows that passed beside a failure.
   - **Only one re-review.** What remains after it goes to a follow-up issue, unless the owner asks for another round. A blocking finding still needs the owner's explicit acceptance.
5. **Reply to each review comment** with its fix or the reason it was declined, as the owner decided at G2.
6. **Ready to merge.**
   - **Wait for CI once, on the final head:** `timeout 240 gh pr checks <pr> --watch --fail-fast`, again while it exits 124. Then run `node .claude/scripts/handoff-check.cjs --ci <pr> <the SHA you pushed>`, which checks that SHA and the required jobs by name. A turn that ends before this says that CI is still running on `<sha>`, and the next turn checks it first.
   - Mark the PR ready: `gh pr ready <pr>`.
   - Post the note: "ready to merge at `<head>`, the SHA CI passed on. Reviewed SHA: `<sha>`." When the two differ, name the fixes made since, and say which ones nobody re-read.
   - **Add what `--ci` said about the base.** If the branch must catch up, the owner presses GitHub's "Update branch" first: it needs CI, not a re-review, and `/close` accepts it (D28).
   - **Anything found after G2's decisions that needs no change** (from the re-review, CI or a comment) goes in the note and your report as a note with a recommendation, not as a question (D26). The owner raises it if they want it.
   - **The owner merges,** then runs `/close <n>`: in this session if the merge comes within the hour, after `/clear` if it comes later, or if the plan has a `## Launch` section (D28, a trial).

## Never

- Never review a SHA other than the handed-off head.
- Never merge, approve your own PR, or disable a check.
- Never post an unfixed security finding publicly. Report it to the owner directly.
