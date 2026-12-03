#!/usr/bin/env node
/**
 * claude-setup installer
 *
 * Installs the Claude Code plugins, skills, tools and settings listed in setup.json.
 * Plugins and skills are pulled fresh from their original GitHub repos; nothing
 * third-party is vendored here.
 *
 *   node install.mjs                 show the plan, confirm, install what is missing
 *   node install.mjs --check         show what is installed and what is missing
 *   node install.mjs --dry-run       print every command without running anything
 *   node install.mjs --yes           do not ask for confirmation
 *   node install.mjs --only skills   run only some sections (settings,plugins,skills,tools)
 *   node install.mjs --skip tools    leave some sections out
 *   node install.mjs --force         reinstall / update items that are already there
 *
 * Needs Node 18+, git and Claude Code. Respects CLAUDE_CONFIG_DIR.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const IS_WIN = process.platform === 'win32';
const HOME = os.homedir();
const SECTIONS = ['settings', 'plugins', 'skills', 'tools'];

// ───────────────────────────── output ─────────────────────────────

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const c = {
  bold: paint('1'), dim: paint('2'), red: paint('31'), green: paint('32'),
  yellow: paint('33'), cyan: paint('36'), accent: paint('38;5;209'),
};
const sym = { ok: c.green('✔'), miss: c.red('✖'), skip: c.dim('·'), warn: c.yellow('!'), new: c.accent('+') };

const log = (...a) => console.log(...a);
const fail = (msg) => { console.error(`${c.red('error')} ${msg}`); process.exit(1); };
const heading = (title, note = '') => log(`\n${c.bold(c.accent('▍'))}${c.bold(title)} ${c.dim(note)}`);

// ───────────────────────────── args ─────────────────────────────

function parseArgs(argv) {
  const opts = { check: false, dryRun: false, yes: false, force: false, help: false, only: null, skip: [] };
  const list = (v, flag) => {
    if (!v || v.startsWith('-')) fail(`${flag} needs a value, e.g. ${flag} skills,plugins`);
    return v.split(',').map((s) => s.trim()).filter(Boolean);
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') opts.check = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '-y' || a === '--yes') opts.yes = true;
    else if (a === '--force') opts.force = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--only') opts.only = list(argv[++i], '--only');
    else if (a === '--skip') opts.skip = list(argv[++i], '--skip');
    else if (a.startsWith('--only=')) opts.only = list(a.slice(7), '--only');
    else if (a.startsWith('--skip=')) opts.skip = list(a.slice(7), '--skip');
    else fail(`unknown option ${a} (try --help)`);
  }
  for (const s of [...(opts.only ?? []), ...opts.skip]) {
    if (!SECTIONS.includes(s)) fail(`unknown section "${s}", use one of: ${SECTIONS.join(', ')}`);
  }
  return opts;
}

const HELP = `
${c.bold('claude-setup')} — installs this Claude Code setup on any machine

${c.bold('Usage')}
  node install.mjs [options]

${c.bold('Options')}
  --check            show what is installed and what is missing, change nothing
  --dry-run          print every command without running it
  -y, --yes          do not ask for confirmation
  --only <list>      only these sections: ${SECTIONS.join(', ')}
  --skip <list>      leave these sections out
  --force            reinstall / update items that are already installed
  -h, --help         this help

${c.bold('Environment')}
  CLAUDE_CONFIG_DIR  Claude Code config folder (default: ~/.claude)
  NO_COLOR           plain output
`;

// ───────────────────────────── helpers ─────────────────────────────

const expandHome = (p) => (p === '~' ? HOME : /^~[\\/]/.test(p) ? path.join(HOME, p.slice(2)) : p);
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR
  ? path.resolve(expandHome(process.env.CLAUDE_CONFIG_DIR))
  : path.join(HOME, '.claude');
const pretty = (p) => (p.startsWith(HOME) ? `~${p.slice(HOME.length)}` : p);
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function which(cmd) {
  const r = spawnSync(IS_WIN ? 'where' : 'which', [cmd], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() || null : null;
}

// cmd.exe joins arguments without quoting when shell:true, so quote them ourselves.
const quoteWin = (a) => (/[\s"&|<>^()%!,;=]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
const display = (cmd, args) => [cmd, ...args].map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ');

function spawn(cmd, args, { cwd, capture = false } = {}) {
  // .cmd/.bat shims (npx, npm-installed claude) need a shell on Windows; absolute .exe paths do not.
  const useShell = IS_WIN && !(path.isAbsolute(cmd) && /\.exe$/i.test(cmd));
  const stdio = capture ? ['ignore', 'pipe', 'pipe'] : 'inherit';
  const res = useShell
    ? spawnSync([cmd, ...args].map(quoteWin).join(' '), { cwd, stdio, shell: true, encoding: 'utf8' })
    : spawnSync(cmd, args, { cwd, stdio, encoding: 'utf8' });
  if (res.error) return { ok: false, error: res.error.message, stdout: '' };
  return { ok: res.status === 0, code: res.status, stdout: res.stdout ?? '' };
}

let OPTS;
function run(cmd, args, { cwd } = {}) {
  log(`    ${c.dim('$ ' + display(path.isAbsolute(cmd) ? path.basename(cmd) : cmd, args))}`);
  if (OPTS.dryRun) return { ok: true, dry: true };
  const r = spawn(cmd, args, { cwd });
  if (!r.ok) log(`    ${sym.warn} ${c.yellow(r.error ?? `exited with code ${r.code}`)}`);
  return r;
}

function findBash() {
  if (!IS_WIN) return which('bash');
  // Never fall back to C:\Windows\System32\bash.exe: that is WSL, not Git Bash.
  const candidates = [process.env.CLAUDE_CODE_GIT_BASH_PATH];
  const git = which('git');
  if (git) {
    let dir = path.dirname(git);
    for (let i = 0; i < 3; i++, dir = path.dirname(dir)) {
      candidates.push(path.join(dir, 'bin', 'bash.exe'), path.join(dir, 'usr', 'bin', 'bash.exe'));
    }
  }
  candidates.push(
    'C:\\Program Files\\Git\\bin\\bash.exe',
    path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Git', 'bin', 'bash.exe'),
  );
  return candidates.find((p) => p && fs.existsSync(p)) ?? null;
}

// ───────────────────────────── state ─────────────────────────────

function installedPluginIds(haveClaude) {
  if (haveClaude) {
    const r = spawn('claude', ['plugin', 'list', '--json'], { capture: true });
    try { if (r.ok) return JSON.parse(r.stdout).map((p) => p.id); } catch { /* fall through */ }
  }
  const file = readJson(path.join(CLAUDE_DIR, 'plugins', 'installed_plugins.json'), {});
  return Object.keys(file.plugins ?? {});
}

function knownMarketplaces(haveClaude) {
  if (haveClaude) {
    const r = spawn('claude', ['plugin', 'marketplace', 'list', '--json'], { capture: true });
    try { if (r.ok) return new Set(JSON.parse(r.stdout).map((m) => m.name)); } catch { /* fall through */ }
  }
  return new Set(Object.keys(readJson(path.join(CLAUDE_DIR, 'plugins', 'known_marketplaces.json'), {})));
}

// A plugin counts as installed whatever marketplace it came from (a local copy counts too).
const pluginInstalled = (ids, p) => ids.some((id) => id.split('@')[0] === p.id);
const hasSkill = (name) => fs.existsSync(path.join(CLAUDE_DIR, 'skills', name, 'SKILL.md'));
const hasPath = (rel) => fs.existsSync(path.join(CLAUDE_DIR, rel));

function settingsDiff(manifest) {
  const wanted = readJson(path.join(ROOT, manifest.settings), null);
  if (!wanted) fail(`cannot read ${manifest.settings}`);
  const file = path.join(CLAUDE_DIR, 'settings.json');
  let current = {};
  if (fs.existsSync(file)) {
    try { current = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {
      return { file, broken: true, changes: [] };
    }
  }
  const next = structuredClone(current);
  const changes = [];
  (function merge(target, src, prefix) {
    for (const [k, v] of Object.entries(src)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (isPlainObject(v)) {
        if (!isPlainObject(target[k])) target[k] = {};
        merge(target[k], v, key);
      } else if (JSON.stringify(target[k]) !== JSON.stringify(v)) {
        changes.push({ key, from: target[k], to: v });
        target[k] = v;
      }
    }
  })(next, wanted, '');
  return { file, existed: fs.existsSync(file), next, changes };
}

// ───────────────────────────── results ─────────────────────────────

const results = [];
const record = (section, name, status, note = '') => {
  results.push({ section, name, status, note });
  const icon = { installed: sym.new, present: sym.ok, failed: sym.miss, skipped: sym.skip, planned: sym.new }[status];
  const label = {
    installed: c.green('installed'), present: c.dim('already there'), failed: c.red('failed'),
    skipped: c.dim('skipped'), planned: c.accent('would install'),
  }[status];
  log(`  ${icon} ${name.padEnd(30)} ${label}${note ? c.dim('  ' + note) : ''}`);
};
const outcome = (r) => (r.dry ? 'planned' : r.ok ? 'installed' : 'failed');
// A tool installer can exit 0 and still put things somewhere else; trust the files, not the exit code.
const recordTool = (t, r) => {
  if (r.dry || !r.ok) return record('tools', t.id, outcome(r));
  if (hasPath(t.detect)) return record('tools', t.id, 'installed');
  record('tools', t.id, 'failed', `installer ran, but ${t.detect} is not in ${pretty(CLAUDE_DIR)}`);
};

// ───────────────────────────── sections ─────────────────────────────

function doSettings(manifest) {
  heading('Settings', `→ ${pretty(path.join(CLAUDE_DIR, 'settings.json'))}`);
  const d = settingsDiff(manifest);
  if (d.broken) return record('settings', 'settings.json', 'failed', 'not valid JSON, left untouched');
  if (!d.changes.length) return record('settings', 'preferences', 'present', 'model, effort, theme match');
  for (const ch of d.changes) {
    log(`    ${c.dim(ch.key.padEnd(44))} ${c.dim(JSON.stringify(ch.from) ?? '—')} ${c.cyan('→')} ${JSON.stringify(ch.to)}`);
  }
  if (OPTS.dryRun) return record('settings', 'preferences', 'planned', `${d.changes.length} key(s)`);
  fs.mkdirSync(CLAUDE_DIR, { recursive: true });
  if (d.existed) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    fs.copyFileSync(d.file, `${d.file}.bak-${stamp}`);
    log(`    ${c.dim(`backup: settings.json.bak-${stamp}`)}`);
  }
  fs.writeFileSync(d.file, JSON.stringify(d.next, null, 2) + '\n');
  record('settings', 'preferences', 'installed', `${d.changes.length} key(s) merged`);
}

function doPlugins(manifest, env) {
  heading('Plugins', `${manifest.plugins.length} from their GitHub marketplaces`);
  if (!env.claude && !OPTS.dryRun) {
    for (const p of manifest.plugins) record('plugins', p.id, 'failed', 'Claude Code CLI not found');
    return;
  }
  const ids = installedPluginIds(env.claude);
  const markets = knownMarketplaces(env.claude);
  for (const p of manifest.plugins) {
    const fullId = `${p.id}@${p.marketplaceName}`;
    const there = pluginInstalled(ids, p);
    if (there && !OPTS.force) { record('plugins', p.id, 'present'); continue; }
    if (there) {
      const installedId = ids.find((id) => id.split('@')[0] === p.id);
      record('plugins', p.id, outcome(run('claude', ['plugin', 'update', installedId])), 'update');
      continue;
    }
    if (!markets.has(p.marketplaceName)) {
      const m = run('claude', ['plugin', 'marketplace', 'add', p.marketplace]);
      if (!m.ok) { record('plugins', p.id, 'failed', `could not add marketplace ${p.marketplace}`); continue; }
      markets.add(p.marketplaceName);
    }
    record('plugins', p.id, outcome(run('claude', ['plugin', 'install', fullId, '--scope', 'user'])));
  }
}

function doSkills(manifest, env) {
  const total = manifest.skills.reduce((n, s) => n + s.skills.length, 0);
  heading('Skills', `${total} from ${manifest.skills.length} repos via the skills CLI`);
  for (const src of manifest.skills) {
    const missing = src.skills.filter((s) => OPTS.force || !hasSkill(s));
    for (const s of src.skills.filter((s) => !missing.includes(s))) record('skills', s, 'present');
    if (!missing.length) continue;
    if (!env.npx && !OPTS.dryRun) { for (const s of missing) record('skills', s, 'failed', 'npx not found'); continue; }
    log(`    ${c.dim(src.source)}`);
    const r = run('npx', ['-y', 'skills@latest', 'add', src.source, '-g', '-y', '-a', 'claude-code', '-s', ...missing]);
    for (const s of missing) {
      const ok = r.dry ? 'planned' : r.ok && hasSkill(s) ? 'installed' : 'failed';
      record('skills', s, ok, ok === 'failed' && r.ok ? 'not found after install' : '');
    }
  }
}

function doTools(manifest, env) {
  heading('Tools', 'with their own installers (skills + agents + hooks)');
  for (const t of manifest.tools) {
    if (hasPath(t.detect) && !OPTS.force) { record('tools', t.id, 'present'); continue; }
    if (t.type === 'npx') {
      if (!env.npx && !OPTS.dryRun) { record('tools', t.id, 'failed', 'npx not found'); continue; }
      // Run from the home folder so the tool's own installer cannot mistake this repo for a project to install into.
      const r = run('npx', ['-y', `${t.package}@latest`, ...t.args], { cwd: t.cwd ? path.resolve(expandHome(t.cwd)) : HOME });
      recordTool(t, r);
    } else if (t.type === 'git-script') {
      const dir = path.resolve(expandHome(t.dir));
      const bash = findBash();
      if (!env.git && !OPTS.dryRun) { record('tools', t.id, 'failed', 'git not found'); continue; }
      if (!bash && !OPTS.dryRun) { record('tools', t.id, 'failed', IS_WIN ? 'Git Bash not found (install Git for Windows)' : 'bash not found'); continue; }
      const fetch = fs.existsSync(path.join(dir, '.git'))
        ? run('git', ['-C', dir, 'pull', '--ff-only'])
        : run('git', ['clone', '--depth', '1', t.repo, dir]);
      if (!fetch.ok) { record('tools', t.id, 'failed', 'git clone/pull failed'); continue; }
      const script = path.join(dir, t.script).replace(/\\/g, '/');
      recordTool(t, run(bash ?? 'bash', [script, ...t.args], { cwd: HOME }));
    } else {
      record('tools', t.id, 'failed', `unknown tool type ${t.type}`);
    }
  }
}

// ───────────────────────────── check ─────────────────────────────

function doCheck(manifest, env) {
  const line = (ok, name, note = '') => log(`  ${ok ? sym.ok : sym.miss} ${name.padEnd(30)} ${ok ? c.dim('installed') : c.red('missing')}${note ? c.dim('  ' + note) : ''}`);
  let missing = 0;
  const tally = (ok) => { if (!ok) missing++; return ok; };

  heading('Settings', pretty(path.join(CLAUDE_DIR, 'settings.json')));
  const d = settingsDiff(manifest);
  if (d.broken) { tally(false); log(`  ${sym.miss} settings.json is not valid JSON`); }
  else if (!d.changes.length) log(`  ${sym.ok} ${'preferences'.padEnd(30)} ${c.dim('match')}`);
  else {
    tally(false);
    log(`  ${sym.warn} ${'preferences'.padEnd(30)} ${c.yellow(`${d.changes.length} differ`)}`);
    for (const ch of d.changes) log(`    ${c.dim(ch.key.padEnd(44))} ${c.dim(JSON.stringify(ch.from) ?? '—')} ${c.cyan('→')} ${JSON.stringify(ch.to)}`);
  }

  heading('Plugins');
  const ids = installedPluginIds(env.claude);
  for (const p of manifest.plugins) {
    const id = ids.find((i) => i.split('@')[0] === p.id);
    line(tally(Boolean(id)), p.id, id ?? '');
  }

  heading('Skills');
  for (const src of manifest.skills) for (const s of src.skills) line(tally(hasSkill(s)), s, src.source);

  heading('Tools');
  for (const t of manifest.tools) line(tally(hasPath(t.detect)), t.id);

  const legacy = manifest.retired.filter((r) => hasSkill(r.name));
  if (legacy.length) {
    heading('Legacy', 'still installed here, retired upstream');
    for (const r of legacy) log(`  ${sym.warn} ${r.name.padEnd(30)} ${c.dim(r.replacedBy ? `→ now in ${r.replacedBy}` : r.note)}`);
  }

  log(`\n  ${missing ? c.yellow(`${missing} item(s) missing or different`) + c.dim(' — run without --check to install') : c.green('Everything from setup.json is installed.')}\n`);
}

// ───────────────────────────── main ─────────────────────────────

async function confirm(question) {
  if (OPTS.yes || OPTS.dryRun) return true;
  if (!process.stdin.isTTY) fail('no terminal to ask for confirmation; run again with --yes');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(question)).trim().toLowerCase();
  rl.close();
  return answer === '' || answer === 'y' || answer === 'yes' || answer === 'j' || answer === 'ja';
}

async function main() {
  OPTS = parseArgs(process.argv.slice(2));
  if (OPTS.help) { log(HELP); return; }

  const [major] = process.versions.node.split('.').map(Number);
  if (major < 18) fail(`Node 18 or newer is needed (found ${process.versions.node})`);

  const manifest = readJson(path.join(ROOT, 'setup.json'), null);
  if (!manifest) fail('cannot read setup.json next to install.mjs');

  const env = { claude: which('claude'), git: which('git'), npx: which('npx') };

  log(`\n  ${c.bold(c.accent('claude-setup'))}  ${c.dim('·')}  ${c.dim(manifest.repo)}`);
  log(`  ${c.dim('config dir')}  ${pretty(CLAUDE_DIR)}`);
  log(`  ${c.dim('tools     ')}  claude ${env.claude ? sym.ok : sym.miss}   git ${env.git ? sym.ok : sym.miss}   npx ${env.npx ? sym.ok : sym.miss}`);

  if (OPTS.check) return doCheck(manifest, env);

  const sections = SECTIONS.filter((s) => (!OPTS.only || OPTS.only.includes(s)) && !OPTS.skip.includes(s));
  if (!env.claude && !OPTS.dryRun && sections.includes('plugins')) {
    log(`\n  ${sym.warn} ${c.yellow('Claude Code is not on PATH.')} Install it first: ${c.cyan('https://claude.com/claude-code')}`);
  }

  const skillCount = manifest.skills.reduce((n, s) => n + s.skills.length, 0);
  const plan = {
    settings: 'model, effort, theme & co. merged into settings.json (backup first)',
    plugins: manifest.plugins.map((p) => p.id).join(', '),
    skills: `${skillCount} skills from ${manifest.skills.length} repos`,
    tools: manifest.tools.map((t) => t.id).join(', '),
  };
  log('');
  for (const s of sections) log(`  ${c.accent(s.padEnd(9))} ${plan[s]}`);
  if (OPTS.dryRun) log(`\n  ${c.yellow('dry run')} ${c.dim('— nothing will be changed')}`);
  log('');

  if (!(await confirm(`  Install now? ${c.dim('[Y/n]')} `))) { log('  Cancelled.'); return; }

  if (sections.includes('settings')) doSettings(manifest);
  if (sections.includes('plugins')) doPlugins(manifest, env);
  if (sections.includes('skills')) doSkills(manifest, env);
  if (sections.includes('tools')) doTools(manifest, env);

  const n = (st) => results.filter((r) => r.status === st).length;
  const failed = results.filter((r) => r.status === 'failed');
  log(`\n  ${c.bold('Done.')}  ${c.green(`${n('installed')} installed`)} · ${c.dim(`${n('present')} already there`)}${n('planned') ? ` · ${c.accent(`${n('planned')} would install`)}` : ''} · ${failed.length ? c.red(`${failed.length} failed`) : c.dim('0 failed')}`);
  if (failed.length) for (const f of failed) log(`    ${sym.miss} ${f.section}/${f.name}${f.note ? c.dim('  ' + f.note) : ''}`);

  log(`\n  ${c.bold('Next')}`);
  log(`   1. Restart Claude Code so it loads the new plugins, skills and hooks.`);
  log(`   2. Log in with your claude.ai account: connectors and account skills come along by themselves.`);
  log(`   3. Optional MCP servers: ${c.cyan('docs/MCP.md')}`);
  log(`   4. Check any time: ${c.cyan('node install.mjs --check')}\n`);

  process.exitCode = failed.length ? 1 : 0;
}

main().catch((e) => fail(e?.stack ?? String(e)));
