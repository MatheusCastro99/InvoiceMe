#!/usr/bin/env node
'use strict';
// H5: SessionStart on startup|clear (Evidence/OPTIMIZATION_PLAN.md §6.2, D3, F4).
// One line of state per active issue, so a fresh session (or the /clear fallback after plan accept)
// knows where the work stands. Prints nothing when no issue is active.
// It reports and never instructs, except after /clear: that is the plan-accept fallback (F4), where the
// next step is Block B. A session started for anything else must not start building on its own.

const fs = require('fs');
const path = require('path');
const { repoRoot, workDir, log } = require('../lib/harness.cjs');

// The step the plan leaves to the owner before the review, or '' (D28, #11 §27).
function ownerStep(dir) {
  let plan = '';
  try { plan = fs.readFileSync(path.join(dir, 'plan.md'), 'utf8'); } catch { /* no plan here: no step known */ }
  const step = (plan.match(/^Before review:[ \t]*(\S.*)$/m) || ['', ''])[1].trim();
  return /^none\b/i.test(step) ? '' : step.slice(0, 120);
}

function stateLines(root, source) {
  const w = workDir(root);
  if (!fs.existsSync(w)) return [];
  const lines = [];
  for (const n of fs.readdirSync(w).filter(n => /^\d+$/.test(n)).sort()) {
    const d = path.join(w, n);
    const blocked = path.join(d, 'BLOCKED');
    const handoff = path.join(d, 'handoff.md');
    if (fs.existsSync(blocked)) {
      const check = (fs.readFileSync(blocked, 'utf8').match(/^check:\s*(\S+)/m) || [])[1] || 'a check';
      lines.push(`#${n} is BLOCKED on ${check} → owner decision (see .harness/work/${n}/BLOCKED); don't push or hand off`);
    } else if (fs.existsSync(handoff)) {
      const step = ownerStep(d);
      lines.push(/^Status:\s*BLOCKED/m.test(fs.readFileSync(handoff, 'utf8'))
        ? `Handoff for #${n} is BLOCKED → owner decision`
        : `Handoff for #${n} ready; next is ${step ? `the owner's step (${step}), then ` : ''}/review ${n}, or /close ${n} once the PR is merged`);
    } else if (fs.existsSync(path.join(d, 'plan.md'))) {
      lines.push(source === 'clear'
        ? `Plan for #${n} accepted → Block B: invoke the build skill with .harness/work/${n}/plan.md`
        : `Plan for #${n} in progress (.harness/work/${n}/plan.md); Block B runs only when the owner asks, so don't start it`);
    }
  }
  return lines.slice(0, 3);
}

try {
  let source;
  try { source = JSON.parse(fs.readFileSync(0, 'utf8')).source; } catch { /* no input: treat as startup */ }
  const root = repoRoot();
  const lines = stateLines(root, source);
  if (lines.length) log(root, { tool: 'session-state', source: source || 'startup', lines: lines.length });
  if (lines.length) process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: `[harness session-state] ${lines.join(' · ')}` },
  }));
} catch { /* state is a convenience; a fresh session works without it */ }

module.exports = { stateLines };
