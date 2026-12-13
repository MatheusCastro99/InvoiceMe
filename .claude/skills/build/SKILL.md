---
name: build
description: Block B of the harness workflow. Implements an approved plan sub-phase by sub-phase, then pushes a draft PR and writes the handoff. Use only when an approved plan in .harness/work/<issue>/plan.md says to invoke it.
argument-hint: <issue-number>
context: fork
agent: builder
background: false
---

# Build: Block B (autonomous)

The plan in `.harness/work/<n>/plan.md` is your scope and your only inherited context. Find `<n>` from the arguments (`$ARGUMENTS`), from the session-state line, or from the single plan under `.harness/work/`. Read the plan in full before anything else.

## You run as a forked subagent

The `builder` agent runs this skill on Sonnet (D12), apart from the main session, which only relays your reply.

- **Run every command in the foreground and wait for it.** Don't background a command or end your turn while one runs: ending your turn returns you to the main session. A finish guard sends you back unless there's a handoff, `BLOCKED`, or a `QUESTION:` line.
- **You can't ask the owner.** If rule 4 below stops you, commit nothing past the gap and end your reply with one line: `QUESTION: <the question>`. The main session relays it.
- **A `## Launch` section isn't yours:** `/close` runs it after the merge.
- **Resuming:** started again with an answer after the issue number in the arguments, treat each sub-phase already committed (one `(#<n>)` commit each, in plan order) as done and continue with the next.
- **Amending (`<n> amend`, D26):** the plan now ends with a sub-phase added after G1: `G2 fixes` (from `review`) or `Added scope` (the owner's, before the review, D28). The ones before it are done. Skip Start steps 2–3 (the plan is posted and you're on the PR branch) and the PR in Exit step 2 (it exists: just push); post just the new sub-phase to the issue instead. Build it, then exit as below: the handoff is for the new head, with the new commits under Commits. After `G2 fixes`, end with `MAIN SESSION: run the narrow re-review for #<n> (review step 5).` in place of step 6's lines. `Added scope` goes into the full review, so it ends with step 6's.

## Start

1. If `.harness/work/<n>/BLOCKED` exists, stop and tell the owner. Don't work around it.
2. **Post the approved plan to the issue**, once: `gh issue comment <n> --body-file .harness/work/<n>/plan.md`. Save the comment URL in `.harness/work/<n>/plan-comment.txt`. Skip this if that file exists.
3. **Branch:** if you're on the default branch, update it and create `<type>/<n>-<short-name>` (`feat`, `fix`, `docs`, `chore`).

## For each sub-phase, in order

1. **Implement** what the plan says.
   - Keep to its "Invariants to preserve".
   - Don't re-explore its "Rejected approaches".
   - The file-check hook lints each edit; fix what it reports.
   - On a UI sub-phase, follow the project's `frontend-design` skill if it has one.
2. **Need to read code the plan didn't cover?** Read only that code yourself, narrowly: search first, then the lines you need. You already run on Sonnet in a fresh context, so a subagent would only add a hop (D23).
3. **Run the sub-phase's check** through the runner: `node .claude/scripts/check.cjs <id>`. For an automated observable, run it and keep the evidence. Fix what fails.
   - **A UI check isn't yours:** `review` runs it on the `ui-check` agent at the handed-off SHA (D26). Make sure the throwaway data the plan names exists or can be made, and list the check under the handoff's Checks as "in review (ui-check)". Don't look at the app yourself: no screenshots, browser pane, emulator or UIAutomation (D27).
4. **Docs:**
   - Stage the change, then run `node .claude/scripts/stale-docs.cjs --staged`.
   - Update each candidate doc that is now wrong, in this same commit.
   - A doc that is still accurate stays as it is; list it in the handoff's Docs as "left unchanged", with why.
   - Also check the docs the plan listed: the script can't see drift that names no path.
   - Update a doc line the change makes untrue even when the plan limits the files: the plan's file list scopes the code, not the docs it falsifies. List the line under the handoff's Docs.
5. **Commit**, one commit per sub-phase: `<type>: <summary> (#<n>)`.

The Stop gate won't let you stop while fast checks fail. After 3 failures it writes `BLOCKED`. Then:

- write the handoff with `Status: BLOCKED` (below)
- don't push and don't open a PR
- stop

## Stop and ask (Working Agreements rule 5)

Anything the plan doesn't cover stops the work: a behaviour change, a new dependency, a scope change, or breaking a Small tier's criteria. Ask the owner and wait. A scope change goes into the issue before it goes into the code.

## Exit (only without BLOCKED)

1. Run `node .claude/scripts/check.cjs full`. Fix what fails.
2. Push: `git push -u origin <branch>`. Open a **draft** PR: `gh pr create --draft --title "<summary> (#<n>)" --body "Closes #<n>. Plan: <plan comment URL>"`.
3. **Bind the handoff to one commit:**
   - Wait for CI on the pushed head: `timeout 240 gh pr checks <pr> --watch --fail-fast`, run again while it exits 124 (timed out): each wait stays within the cache's lifetime. Never close, reopen or re-run the PR's CI yourself (D27).
   - **If the required jobs haven't started 10 minutes after the push** (queued, or no jobs at all), stop polling. Write the handoff with `Status: BLOCKED` and "CI never started" under Known gaps, and end with `MAIN SESSION: CI hasn't started on <PR url>; ask the owner whether to re-run it or wait.` (D27)
   - If a check fails, fix it, run `full` again, push, and wait again.
   - When CI passes, record `gh pr view <pr> --json headRefOid`. Every job in `requiredCiChecks` must have run and passed; `--watch` lists only the jobs that ran, so `handoff-check --verify-head` checks them by name (D26).
4. **PR monitoring (Auto-fix) stays off from the handoff until the merge,** so nothing pushes after the handoff. You can't reach the app's PR tools from the fork, so end your reply with this line, which the main session acts on: `MAIN SESSION: turn off Auto-fix for <PR url> if it is on.`
5. **Handoff, on both tiers:**
   - Write `.harness/work/<n>/handoff.md` in exactly this shape. Every section is filled in or says "none":

     ```markdown
     # Handoff: #<n> → Review
     Status: READY | BLOCKED
     Plan: .harness/work/<n>/plan.md (issue comment: <url>) · Branch: <branch> · PR: <url> (draft)
     PR head: <sha> · CI on that head: pass | fail | none
     ## Commits
     ## Checks
     <check id> → pass/fail, with counts
     Not verifiable here: <what no check covers> (or "none")
     ## Deviations from the plan
     ## Decisions made inside the plan's latitude
     ## Docs
     Updated: <files>. Script-flagged but left unchanged: <doc — why>
     ## Open questions for G2
     ## Known gaps / risks
     ```

   - Validate it with `node .claude/scripts/handoff-check.cjs .harness/work/<n>/handoff.md --verify-head`, and fix it until it passes.
   - Post it to the issue (`gh issue comment <n> --body-file …`). In the posted copy, replace anything security-sensitive with "withheld"; keep it in the local file.
   - **Before posting anything** (the handoff, a PR body, a comment), search it for each detail the plan says never to quote, and take out any you find (D26). A posted comment that carries one is deleted (`gh api -X DELETE repos/{owner}/{repo}/issues/comments/<id>`) and posted again, never edited: GitHub keeps the edit history.
6. **Then stop. Don't run `review` yourself:** G2 is triaged on Opus, outside the fork (D22). On either tier, end with the line the plan's `Before review:` calls for (D28):
   - **`none`:** `MAIN SESSION: run the review skill for #<n> now, in this session.`
   - **A step:** `MAIN SESSION: before the review of #<n>, ask the owner to <the step>. Don't start the review yet.`
   - **No such line:** `MAIN SESSION: the plan for #<n> has no "Before review" line; ask the owner whether anything comes before the review.`

## Never

- Never push to the default branch, force-push, or merge.
- Never edit the hooks, the check scripts or `harness.json` to make a check pass.
- Never push or open a PR while `BLOCKED` exists.
