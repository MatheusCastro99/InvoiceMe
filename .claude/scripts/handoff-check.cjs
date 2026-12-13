#!/usr/bin/env node
'use strict';
// S3: validates a handoff (Evidence/OPTIMIZATION_PLAN.md §5.5) or, with --plan, a plan (§5.4).
// Usage: node .claude/scripts/handoff-check.cjs <file> [--plan] [--verify-head]
//        node .claude/scripts/handoff-check.cjs --ci <pr> <sha>
// --verify-head also checks that the PR head is the handed-off SHA and that every requiredCiChecks job passed on it.
// --ci checks the same for a commit pushed after the review started, without a handoff (D28, #11 §15), and says whether
// the base makes a branch behind it catch up first (§22).
// Exit 0 valid · 1 invalid (problems listed) · 3 refused (BLOCKED, or the PR head moved; F3, F5) · 2 error.
// It fails closed: anything it can't confirm is a problem, not a pass.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { HarnessError, tag, repoRoot, workDir, loadConfig, log } = require('../lib/harness.cjs');

const MAX_CHARS = { handoff: 8000, plan: 20000 }; // ≈ 2k and 5k tokens at 4 characters per token (§5.2)
// A plan over 12,000 characters (≈ 3k tokens) is valid with a warning, and fails only over the 20,000 ceiling
// (D27, #9 §30 X3; its wording, D28, #11 §1): on D26, 89 plans were trimmed to the old hard 12k, each a recheck on Opus.
const PLAN_TARGET = 12000;

const HANDOFF_SECTIONS = ['Commits', 'Checks', 'Deviations from the plan', 'Decisions made inside the plan\'s latitude',
  'Docs', 'Open questions for G2', 'Known gaps / risks'];
const PLAN_SECTIONS = ['Scope (decided at G1)', 'Facts checked / corrected', 'Acceptance criteria', 'Sub-phases',
  'Rejected approaches', 'Invariants to preserve', 'Docs likely to go stale', 'Out of scope'];

class Refuse extends Error {}

// "## Heading" -> body text, for the level-2 sections of a markdown file.
function sections(text) {
  const out = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (m) { current = m[1]; out.set(current, []); } else if (current) out.get(current).push(line);
  }
  return new Map([...out].map(([k, v]) => [k, v.join('\n').trim()]));
}

function requireSections(text, names, problems) {
  const s = sections(text);
  for (const name of names) {
    if (!s.has(name)) problems.push(`missing section "## ${name}"`);
    else if (!s.get(name)) problems.push(`section "## ${name}" is empty; write "none" if there is nothing`);
  }
  return s;
}

// gh's JSON. `gh pr checks` exits non-zero while a check is pending or failing but still prints it, so `lenient` reads it.
function gh(root, args, lenient) {
  const fake = process.env.HARNESS_GH;
  const [cmd, argv] = fake ? [process.execPath, [fake, ...args]] : ['gh', args];
  let out;
  try { out = execFileSync(cmd, argv, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) {
    out = lenient ? String(e.stdout || '').trim() : '';
    if (!out) throw new HarnessError(`gh ${args.join(' ')} failed: ${String(e.stderr || e.message).trim()}`);
  }
  try { return JSON.parse(out); } catch (e) { throw new HarnessError(`unreadable gh output: ${e.message}`); }
}

// The PR's head first, since a push GitHub dropped leaves the old head with its old, passing checks; then the required
// jobs by name, since one that didn't run isn't a pass (D26: #30's handoff said "CI: pass" with Lint never run).
function headState(root, cfg, pr, sha) {
  const { headRefOid: current = '', baseRefName: base } = gh(root, ['pr', 'view', pr, '--json', 'headRefOid,baseRefName']);
  if (!current || !current.startsWith(sha) && !sha.startsWith(current)) return { current, moved: true };
  const required = cfg.requiredCiChecks || [];
  const checks = required.length ? gh(root, ['pr', 'checks', pr, '--json', 'name,state,bucket'], true) : [];
  const passed = new Set(checks.filter(c => c.bucket === 'pass' || c.state === 'SUCCESS').map(c => c.name));
  return { current, base, missing: required.filter(name => !passed.has(name)) };
}

// Whether the branch is behind its base, and whether the base then wants it updated before the merge (#11 §22), by its
// rulesets or its classic protection. What can't be read is said, not guessed.
function baseNote(root, base, sha) {
  const name = encodeURIComponent(base);
  const api = (route, jq) => gh(root, ['api', `repos/{owner}/{repo}/${route}`, '--jq', jq]);
  let behind, strict;
  try { behind = api(`compare/${name}...${sha}`, '.behind_by'); } catch { return `couldn't compare the branch with ${base}`; }
  if (!behind) return `the branch is up to date with ${base}`;
  const lead = `the branch is ${behind} commit(s) behind ${base}`;
  try {
    strict = api(`rules/branches/${name}`, 'any(.[]; .parameters.strict_required_status_checks_policy == true)');
    if (!strict) try { strict = api(`branches/${name}/protection/required_status_checks`, '.strict'); }
      catch (e) { if (!/HTTP 404/.test(e.message)) throw e; } // no classic protection
  } catch { return `${lead}; couldn't read whether ${base} requires an up-to-date branch`; }
  return strict ? `${lead}, and ${base} requires an up-to-date branch: "Update branch" comes before the merge` : `${lead}, and ${base} doesn't require it to catch up`;
}

function checkCi(root, cfg, pr, sha) {
  // Without the list, "passed" would be a claim about jobs nobody named.
  if (!(cfg.requiredCiChecks || []).length) throw new HarnessError('harness.json names no requiredCiChecks, so there is nothing to check by name');
  const { current, base, moved, missing } = headState(root, cfg, pr, sha);
  if (moved) throw new Refuse(`the PR is at ${current}, not ${sha}. If ${sha} was just pushed, GitHub hasn't taken it: its CI hasn't run`);
  return missing.length ? { problems: [`required CI jobs not passing or not run on ${sha}: ${missing.join(', ')}`] }
    : { problems: [], note: `CI passed on ${sha}, the PR's head; ${baseNote(root, base, current)}` };
}

function checkHandoff(root, cfg, text, { verifyHead }) {
  const problems = [];
  const field = re => (text.match(re) || [])[1];
  const issue = field(/^#\s*Handoff:\s*#(\d+)/m);
  const status = field(/^Status:\s*(READY|BLOCKED)\s*$/m);
  const branch = field(/Branch:\s*`?([^\s`·]+)`?/);
  const pr = field(/PR:\s*(\S+)/);
  const head = field(/PR head:\s*([0-9a-f]{7,40})\b/);
  const ci = field(/CI on that head:\s*(pass|fail|none)\b/);

  if (!issue) problems.push('first line must be "# Handoff: #<issue> → Review"');
  if (!status) problems.push('missing "Status: READY" or "Status: BLOCKED"');
  if (!field(/^Plan:\s*(\S+)/m)) problems.push('missing "Plan:"');
  if (!branch) problems.push('missing "Branch:"');

  // F5: a BLOCKED handoff, or a BLOCKED marker on disk, is never reviewed.
  if (status === 'BLOCKED') throw new Refuse('Status is BLOCKED; the owner decides how to proceed (§4, Block B)');
  if (issue && fs.existsSync(path.join(workDir(root), issue, 'BLOCKED')))
    throw new Refuse(`.harness/work/${issue}/BLOCKED exists; a READY handoff can't be reviewed while a check is failing`);

  if (!pr) problems.push('missing "PR:"');
  if (!head) problems.push('missing "PR head: <sha>"');
  if (!ci) problems.push('missing "CI on that head: pass|fail|none"');
  const ciRequired = (cfg.requiredCiChecks || []).length > 0;
  if (ci && ci !== 'pass' && (ci === 'fail' || ciRequired))
    problems.push(`READY needs CI to pass on the handed-off head; it says "${ci}"`);

  const s = requireSections(text, HANDOFF_SECTIONS, problems);
  if (s.has('Checks') && !/Not verifiable here:\s*\S/.test(s.get('Checks')))
    problems.push('the Checks section needs a "Not verifiable here: …" line (or "none")');

  // F3: the review is bound to one commit.
  if (verifyHead && head && pr && problems.length === 0) {
    const { current, moved, missing } = headState(root, cfg, pr, head);
    if (moved)
      throw new Refuse(`the PR head moved: handoff says ${head}, the PR is now at ${current}. ` +
        'CI and the review must run on the new head (F3)');
    if (missing.length) problems.push(`READY needs every required CI job to pass on the head; not passing or not run: ${missing.join(', ')} (D26)`);
  }
  return problems;
}

function checkPlan(cfg, text) {
  const problems = [];
  const header = text.match(/^#\s*Plan:\s*#(\d+).*?Tier:\s*(Standard|Small)\b/m);
  if (!header) problems.push('first line must be "# Plan: #<issue> <title> · Tier: Standard | Small"');
  if (!/^Before review:[ \t]*\S/m.test(text)) problems.push('missing "Before review: none", or the step only the owner can do (D28)');
  if (!/^0\.\s.*\bbuild\b/m.test(text)) problems.push('missing step "0. Invoke the `build` skill …"');
  const s = requireSections(text, PLAN_SECTIONS, problems);

  if (s.has('Acceptance criteria') && !/^- \[ \]\s*\S/m.test(s.get('Acceptance criteria')))
    problems.push('Acceptance criteria needs at least one "- [ ] …" item');

  const body = s.get('Sub-phases') || '';
  const phases = body.split(/^###\s+/m).slice(1);
  if (s.has('Sub-phases') && phases.length === 0) problems.push('Sub-phases needs at least one "### 1. <name>"');
  // A sub-phase added after G1 (D26's G2 fixes, D28's added scope) doesn't count toward Small's one.
  const planned = phases.filter(p => !/^\d+\.\s*(G2 fixes|Added scope)\b/i.test(p));
  if (header && header[2] === 'Small' && planned.length > 1)
    problems.push(`a Small-tier plan has exactly one sub-phase; this one has ${planned.length} (D18)`);
  phases.forEach((p, i) => {
    const name = `sub-phase ${i + 1}`;
    for (const key of ['Files', 'Change', 'Check']) if (!new RegExp(`^- ${key}:\\s*\\S`, 'm').test(p)) problems.push(`${name} needs "- ${key}: …"`);
    const check = (p.match(/^- Check:\s*(.+)$/m) || [])[1];
    if (check) {
      const id = (check.match(/^check\s+`?([\w-]+)`?/) || [])[1];
      if (id && !cfg.checks[id]) problems.push(`${name}: check "${id}" isn't defined in harness.json`);
      if (/^manual\b/i.test(check) && !/^manual\s*[—:-]\s*\S/i.test(check))
        problems.push(`${name}: a manual check needs a reason ("manual — <why it can't be automated>"; F14)`);
    }
  });
  return problems;
}

function run(root, file, { plan, verifyHead }) {
  const cfg = loadConfig(root);
  let text;
  try { text = fs.readFileSync(path.resolve(root, file), 'utf8'); } catch { throw new HarnessError(`can't read ${file}`); }
  const kind = plan ? 'plan' : 'handoff';
  const problems = plan ? checkPlan(cfg, text) : checkHandoff(root, cfg, text, { verifyHead });
  if (text.length > MAX_CHARS[kind])
    problems.push(`${kind} is ${text.length} characters; the budget is ${MAX_CHARS[kind]} (≈ ${MAX_CHARS[kind] / 4} tokens, §5.2)` +
      (plan ? '. An amended plan: condense the done sub-phases to their commits and the plan comment\'s link, without asking (D27)' : ''));
  const over = plan && text.length > PLAN_TARGET;
  return { problems, chars: text.length, note: `${kind} is valid${over ? ` (${text.length} characters, over the ${PLAN_TARGET} target; no trim needed)` : ''}` };
}

if (require.main === module) {
  const args = process.argv.slice(2), ci = args[0] === '--ci', [, pr, sha] = args;
  const file = args.find(a => !a.startsWith('--'));
  const kind = ci ? 'ci' : args.includes('--plan') ? 'plan' : 'handoff';
  const done = (code, msg) => { (code ? console.error : console.log)(tag('handoff-check', msg)); process.exit(code); };
  if (ci ? !/^[0-9a-f]{7,40}$/.test(sha || '') : !file) done(2, 'usage: handoff-check.cjs <file> [--plan] [--verify-head] | --ci <pr> <sha>');
  let root;
  const record = extra => { if (root) log(root, { tool: 'handoff-check', kind, ...(ci ? { sha } : { file }), ...extra }); };
  try {
    root = repoRoot();
    const { problems, note, chars } = ci ? checkCi(root, loadConfig(root), pr, sha)
      : run(root, file, { plan: kind === 'plan', verifyHead: args.includes('--verify-head') });
    record({ result: problems.length ? 'invalid' : 'valid', problems: problems.length, chars });
    if (problems.length) done(1, ci ? problems[0] : `${kind} is not valid:\n- ${problems.join('\n- ')}`);
    done(0, note);
  } catch (e) {
    const refused = e instanceof Refuse;
    record({ result: refused ? 'refused' : 'error', message: e.message });
    done(refused ? 3 : 2, refused ? `REFUSED: ${e.message}` : (e instanceof HarnessError ? e.message : `unexpected error: ${e.stack || e}`));
  }
}

module.exports = { checkHandoff, checkPlan, sections };
