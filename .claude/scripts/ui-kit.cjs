#!/usr/bin/env node
'use strict';
// S6: runs a web app at one commit for `ui-check` (D28, ProdHarnessConfig#11 §5), from harness.json's `ui`.
// On D27 each check built this by hand: a worktree, an install, a build with placeholder settings, a server.
// Usage: node .claude/scripts/ui-kit.cjs up <sha>   start it, and print { url, sha, scratch, app } as JSON
//        node .claude/scripts/ui-kit.cjs stop       stop the servers; the copy and its build stay for a re-check
//        node .claude/scripts/ui-kit.cjs remove     delete the scratch area, unless a server runs there (`close` does this)
// Exit 0 ok · 1 a command failed · 2 error · 3 refused (something else runs there) · 4 no `ui` in harness.json.
//
// Everything lives in a scratch area under the OS temp folder, outside the repo and so outside its lint and test globs.
// The app is only ever the commit asked for: the copy's HEAD and its clean tree are checked, a build belongs to one SHA,
// and an address that already answers is refused, so a check can't pass on another commit's page or the owner's server.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { HarnessError, tag, repoRoot, loadConfig, log, runArgv, spawnArgv, killTree, tail } = require('../lib/harness.cjs');

const MAX_HOURS = 3; // a forgotten server ends by itself
const LOCKS = /(^|\/)(package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|npm-shrinkwrap\.json)$/;

class Refuse extends Error {}
class Failed extends Error {}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };

// One area per checkout: the folder's name for a reader, and a hash so two checkouts never share one.
function area(root) {
  const abs = fs.realpathSync.native(path.resolve(root));
  const id = require('crypto').createHash('sha256').update(abs.toLowerCase()).digest('hex').slice(0, 8);
  const scratch = path.join(fs.realpathSync.native(os.tmpdir()), 'harness-ui', `${path.basename(abs)}-${id}`);
  return { scratch, app: path.join(scratch, 'app'), state: path.join(scratch, 'kit.json'), beat: path.join(scratch, 'beat'),
    stop: path.join(scratch, 'stop'), log: path.join(scratch, 'server.log') };
}

// The server's keeper touches `beat` every second, so a reused process ID can never be mistaken for it. The margin is
// for a machine too busy to start the keeper at once.
const running = a => { try { return Date.now() - fs.statSync(a.beat).mtimeMs < 15000; } catch { return false; } };
const answers = async url => { try { await fetch(url, { signal: AbortSignal.timeout(3000), redirect: 'manual' }); return true; } catch { return false; } };

async function steps(a, ui, kind) {
  for (const c of ui[kind] || []) {
    const r = await runArgv(c.run, { cwd: path.resolve(a.app, c.cwd || '.'), timeoutSec: c.timeoutSec ?? 600, env: { ...process.env, ...ui.env } });
    if (r.code !== 0) throw new Failed(`${kind} failed (${c.run.join(' ')}, ${r.timedOut ? 'timeout' : `exit ${r.code}`}):\n${tail(r.output)}`);
  }
}

// The copy is exactly `sha`: its HEAD, with no tracked file changed (a build may add ignored or untracked ones).
function atCommit(a, sha) {
  try { return git(a.app, 'rev-parse', 'HEAD') === sha && !git(a.app, 'status', '--porcelain', '--untracked-files=no'); } catch { return false; }
}

async function up(root, want) {
  const cfg = loadConfig(root);
  if (!cfg.ui) return null;
  const ui = cfg.ui, a = area(root);
  let sha;
  try { sha = git(root, 'rev-parse', '--verify', `${want}^{commit}`); } catch { throw new HarnessError(`no commit ${want} here; fetch the branch first`); }
  const state = readJson(a.state);
  const result = { url: ui.url, sha, scratch: a.scratch, app: a.app };
  if (running(a)) {
    if (state.sha === sha && atCommit(a, sha) && await answers(ui.url)) return { ...result, reused: 'server' };
    throw new Refuse(`the kit is already running ${state.sha}; run \`stop\` first if that check is over`);
  }
  if (await answers(ui.url)) throw new Refuse(`something else already answers at ${ui.url}, so the kit's app can't be told apart from it; stop that first`);

  fs.mkdirSync(a.scratch, { recursive: true });
  const save = s => { Object.assign(state, s); fs.writeFileSync(a.state, JSON.stringify(state)); };
  let setup = !state.setup;
  if (fs.existsSync(path.join(a.app, '.git'))) {
    const old = git(a.app, 'rev-parse', 'HEAD');
    git(a.app, 'checkout', '--quiet', '--force', '--detach', sha);
    setup = setup || git(a.app, 'diff', '--name-only', old, sha).split('\n').some(f => LOCKS.test(f));
  } else {
    git(root, 'worktree', 'prune');
    git(root, 'worktree', 'add', '--quiet', '--force', '--detach', a.app, sha);
    setup = true;
  }
  const built = !setup && state.built === sha;
  save({ sha, built: built ? sha : null, setup: !setup });
  if (setup) { await steps(a, ui, 'setup'); save({ setup: true }); }
  if (!built) { await steps(a, ui, 'build'); save({ built: sha }); }
  if (!atCommit(a, sha)) throw new Failed(`the copy no longer matches ${sha}: setup or build changed a tracked file:\n${git(a.app, 'status', '--porcelain', '--untracked-files=no')}`);

  fs.rmSync(a.stop, { force: true });
  fs.writeFileSync(a.beat, '');
  spawn(process.execPath, [__filename, 'keep'], { cwd: root, detached: true, windowsHide: true, stdio: 'ignore', env: { ...process.env, CLAUDE_PROJECT_DIR: root } }).unref();
  for (let i = 0; i < 120; i++) {
    await sleep(1000);
    if (!running(a)) throw new Failed(`the server stopped while starting:\n${tail(fs.existsSync(a.log) ? fs.readFileSync(a.log, 'utf8') : '(no output)')}`);
    if (await answers(ui.url)) return { ...result, reused: built ? 'build' : 'nothing' };
  }
  await stop(a);
  throw new Failed(`${ui.url} didn't answer within 2 minutes:\n${tail(fs.readFileSync(a.log, 'utf8'))}`);
}

// Runs detached: owns the servers, so stopping them never needs a saved process ID.
async function keep(root) {
  const ui = loadConfig(root).ui, a = area(root), out = fs.openSync(a.log, 'w');
  const children = [];
  let ended = false;
  const failed = e => { fs.writeSync(out, `${e.message}\n`); ended = true; }; // nobody reads this process's own output
  for (const c of ui.start) {
    try {
      const child = spawnArgv(c.run, { cwd: path.resolve(a.app, c.cwd || '.'), env: { ...process.env, ...ui.env }, stdio: ['ignore', out, out] });
      child.on('error', failed).on('exit', () => { ended = true; });
      children.push(child);
    } catch (e) { failed(e); }
  }
  const until = Date.now() + MAX_HOURS * 3600e3;
  while (!ended && Date.now() < until && !fs.existsSync(a.stop)) { fs.writeFileSync(a.beat, ''); await sleep(1000); }
  for (const c of children) if (c.exitCode === null) killTree(c);
  fs.rmSync(a.beat, { force: true });
}

async function stop(a) {
  if (!running(a)) return false;
  fs.writeFileSync(a.stop, '');
  for (let i = 0; i < 40 && fs.existsSync(a.beat); i++) await sleep(500);
  if (fs.existsSync(a.beat) && running(a)) throw new HarnessError('the server didn\'t stop within 20 seconds');
  return true;
}

// Returns whether there was anything to delete. Only this checkout's own area is touched, and never a running one: at a
// close, that is another issue's check.
function remove(root) {
  const a = area(root);
  if (!fs.existsSync(a.scratch)) return false;
  if (running(a)) throw new Refuse('a check is running there; nothing removed');
  try { git(root, 'worktree', 'remove', '--force', a.app); } catch { /* not registered: the folder goes below */ }
  fs.rmSync(a.scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  git(root, 'worktree', 'prune');
  return true;
}

async function main() {
  const [cmd, sha] = process.argv.slice(2);
  const root = repoRoot();
  const say = msg => console.log(tag('ui-kit', msg));
  if (cmd === 'keep') return keep(root);
  if (cmd === 'up' && sha) {
    const started = Date.now();
    const r = await up(root, sha);
    log(root, { tool: 'ui-kit', result: r ? 'up' : 'none', sha, reused: r && r.reused, ms: Date.now() - started });
    if (!r) { say('harness.json has no `ui`, so there is no kit here: start the app as the project\'s CLAUDE.md says'); return 4; }
    console.log(JSON.stringify(r));
  } else if (cmd === 'stop') say(await stop(area(root)) ? 'stopped; the copy and its build stay for a re-check' : 'nothing was running');
  else if (cmd === 'remove') say(remove(root) ? 'removed' : 'nothing to remove');
  else { console.error(tag('ui-kit', 'usage: ui-kit.cjs up <sha> | stop | remove')); return 2; }
  return 0;
}

if (require.main === module) main().then(code => { process.exitCode = code; }, e => {
  const code = e instanceof Refuse ? 3 : e instanceof Failed ? 1 : 2;
  try { log(repoRoot(), { tool: 'ui-kit', result: { 1: 'failed', 2: 'error', 3: 'refused' }[code] }); } catch { /* not a repo */ }
  console.error(tag('ui-kit', `${code === 3 ? 'REFUSED: ' : ''}${e.message}`));
  process.exitCode = code;
});

module.exports = { area, running, atCommit, remove };
