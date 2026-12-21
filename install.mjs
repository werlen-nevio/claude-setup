#!/usr/bin/env node
/**
 * claude-setup installer
 *
 * Installs the Claude Code plugins, skills, tools and settings listed in setup.json.
 * Plugins and skills are pulled fresh from their original GitHub repos; nothing
 * third-party is vendored here. The guard (NVIDIA SkillSpector, the skill-inspector
 * skill and the skillspector-gate hook) goes in first, and every plugin and skill is
 * scanned with it before it is installed.
 *
 *   node install.mjs                 show the plan, confirm, install what is missing
 *   node install.mjs --check         show what is installed and what is missing
 *   node install.mjs --dry-run       print every command without running anything
 *   node install.mjs --yes           do not ask for confirmation (flagged items are skipped)
 *   node install.mjs --only skills   run only some sections (settings,guard,plugins,skills,tools,mcp)
 *   node install.mjs --skip tools    leave some sections out
 *   node install.mjs --force         reinstall / update items that are already there
 *   node install.mjs --no-scan       install without the SkillSpector scan
 *
 * Needs Node 18+, git and Claude Code (uv for SkillSpector). Respects CLAUDE_CONFIG_DIR.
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
const SECTIONS = ['settings', 'guard', 'plugins', 'skills', 'tools', 'mcp'];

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
  const opts = { check: false, dryRun: false, yes: false, force: false, scan: true, help: false, only: null, skip: [] };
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
    else if (a === '--no-scan') opts.scan = false;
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
  -y, --yes          do not ask for confirmation (items SkillSpector flags are skipped)
  --only <list>      only these sections: ${SECTIONS.join(', ')}
  --skip <list>      leave these sections out
  --force            reinstall / update items that are already installed
  --no-scan          install plugins and skills without the SkillSpector scan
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

function spawn(cmd, args, { cwd, capture = false, env } = {}) {
  // .cmd/.bat shims (npx, npm-installed claude) need a shell on Windows; absolute .exe paths do not.
  const useShell = IS_WIN && !(path.isAbsolute(cmd) && /\.exe$/i.test(cmd));
  const stdio = capture ? ['ignore', 'pipe', 'pipe'] : 'inherit';
  const procEnv = env ? { ...process.env, ...env } : undefined;
  const res = useShell
    ? spawnSync([cmd, ...args].map(quoteWin).join(' '), { cwd, stdio, shell: true, encoding: 'utf8', env: procEnv })
    : spawnSync(cmd, args, { cwd, stdio, encoding: 'utf8', env: procEnv });
  if (res.error) return { ok: false, error: res.error.message, stdout: '' };
  return { ok: res.status === 0, code: res.status, stdout: res.stdout ?? '' };
}

let OPTS;
function run(cmd, args, { cwd, env } = {}) {
  const envShown = Object.entries(env ?? {}).map(([k, v]) => `${k}=${v} `).join('');
  log(`    ${c.dim('$ ' + envShown + display(path.isAbsolute(cmd) ? path.basename(cmd) : cmd, args))}`);
  if (OPTS.dryRun) return { ok: true, dry: true };
  const r = spawn(cmd, args, { cwd, env });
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

function hookRegistered(h) {
  const settings = readJson(path.join(CLAUDE_DIR, 'settings.json'), {});
  const name = path.basename(h.file);
  return (settings.hooks?.[h.event] ?? []).some((e) => (e.hooks ?? []).some((x) => String(x.command ?? '').includes(name)));
}
const hookInstalled = (h) => hasPath(path.join('hooks', path.basename(h.file))) && hookRegistered(h);

function backupSettings(file) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  let name = `${file}.bak-${stamp}`;
  for (let i = 2; fs.existsSync(name); i++) name = `${file}.bak-${stamp}-${i}`;
  fs.copyFileSync(file, name);
  log(`    ${c.dim(`backup: ${path.basename(name)}`)}`);
}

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
  if (d.existed) backupSettings(d.file);
  fs.writeFileSync(d.file, JSON.stringify(d.next, null, 2) + '\n');
  record('settings', 'preferences', 'installed', `${d.changes.length} key(s) merged`);
}

// ───────────────────────────── guard ─────────────────────────────

const GATE = path.join(ROOT, 'hooks', 'skillspector-gate.mjs');

function registerHook(h) {
  const file = path.join(CLAUDE_DIR, 'settings.json');
  let settings = {};
  if (fs.existsSync(file)) {
    try { settings = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return false; }
    backupSettings(file);
  }
  const target = path.join(CLAUDE_DIR, 'hooks', path.basename(h.file)).replace(/\\/g, '/');
  settings.hooks ??= {};
  settings.hooks[h.event] ??= [];
  settings.hooks[h.event].push({
    matcher: h.matcher,
    hooks: [{ type: 'command', command: `node "${target}"`, timeout: h.timeout, statusMessage: h.statusMessage }],
  });
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
  return true;
}

let scannerChecked = false;
/**
 * Runs the skillspector-gate hook on the install command before it runs. True when the
 * install may go ahead: a clean SAFE scan, or the user says yes to a flagged one.
 */
async function scanGate(command, env) {
  if (!OPTS.scan) return true;
  if (OPTS.dryRun) { log(`    ${c.dim('scan with SkillSpector first')}`); return true; }
  if (!env.skillspector && !scannerChecked) {
    scannerChecked = true;
    log(`    ${sym.warn} ${c.yellow('SkillSpector is not installed, so this cannot be scanned.')} ${c.dim('(guard section, needs uv)')}`);
    if (OPTS.yes || !(await confirm(`    Install plugins and skills without scanning? ${c.dim('[y/N]')} `, false))) return false;
    OPTS.scan = false;
    return true;
  }
  if (!env.skillspector) return false;
  log(`    ${c.dim('scanning with SkillSpector …')}`);
  const r = spawnSync(process.execPath, [GATE], {
    input: JSON.stringify({ tool_name: 'Bash', cwd: HOME, tool_input: { command } }),
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  let out = null;
  try { out = JSON.parse(r.stdout).hookSpecificOutput; } catch { /* no result */ }
  if (out && !out.permissionDecision) { log(`    ${sym.ok} ${c.dim('SkillSpector: clean (SAFE)')}`); return true; }
  const reason = out?.permissionDecisionReason ?? `the scan gave no result${r.stderr ? `: ${r.stderr.trim().slice(0, 200)}` : ''}`;
  for (const l of reason.split('\n')) log(`    ${c.yellow(l)}`);
  if (OPTS.yes) return false;
  return confirm(`    Install anyway? ${c.dim('[y/N]')} `, false);
}

async function installSkillSource(section, src, env, scan) {
  const missing = src.skills.filter((s) => OPTS.force || !hasSkill(s));
  for (const s of src.skills.filter((s) => !missing.includes(s))) record(section, s, 'present');
  if (!missing.length) return;
  if (!env.npx && !OPTS.dryRun) { for (const s of missing) record(section, s, 'failed', 'npx not found'); return; }
  log(`    ${c.dim(src.source)}`);
  const args = ['-y', 'skills@latest', 'add', src.source, '-g', '-y', '-a', 'claude-code', '-s', ...missing];
  if (scan && !(await scanGate(display('npx', args), env))) {
    for (const s of missing) record(section, s, 'skipped', 'flagged by SkillSpector, not installed');
    return;
  }
  const r = run('npx', args);
  for (const s of missing) {
    const ok = r.dry ? 'planned' : r.ok && hasSkill(s) ? 'installed' : 'failed';
    record(section, s, ok, ok === 'failed' && r.ok ? 'not found after install' : '');
  }
}

async function doGuard(manifest, env) {
  const g = manifest.guard;
  heading('Guard', 'SkillSpector checks every plugin and skill before it is installed');

  const cli = g.cli;
  if (env.skillspector && !OPTS.force) record('guard', cli.id, 'present');
  else if (!env.uv && !OPTS.dryRun) record('guard', cli.id, 'failed', 'uv not found: https://docs.astral.sh/uv/');
  else {
    const r = run('uv', ['tool', 'install', ...(OPTS.force ? ['--force'] : []), '--python', cli.python, cli.package]);
    if (r.ok && !r.dry) env.skillspector = which(cli.command);
    const status = r.dry ? 'planned' : r.ok && env.skillspector ? 'installed' : 'failed';
    record('guard', cli.id, status, r.ok && !r.dry && !env.skillspector ? `installed, but ${cli.command} is not on PATH yet (uv tool update-shell, then open a new terminal)` : '');
  }

  // The guard's own skill comes from the scanner's repo, so it is not scanned by itself.
  for (const src of g.skills) await installSkillSource('guard', src, env, false);

  for (const h of g.hooks) {
    const src = path.join(ROOT, h.file);
    const dest = path.join(CLAUDE_DIR, 'hooks', path.basename(h.file));
    const current = fs.existsSync(dest) && fs.readFileSync(dest, 'utf8') === fs.readFileSync(src, 'utf8');
    const registered = hookRegistered(h);
    if (current && registered) { record('guard', h.id, 'present'); continue; }
    log(`    ${c.dim(`copy ${h.file} → ${pretty(dest)}${registered ? '' : `; add ${h.event} (${h.matcher}) to settings.json`}`)}`);
    if (OPTS.dryRun) { record('guard', h.id, 'planned'); continue; }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    if (!registered && !registerHook(h)) { record('guard', h.id, 'failed', 'settings.json is not valid JSON, hook not registered'); continue; }
    record('guard', h.id, 'installed', registered ? 'updated' : '');
  }
}

// ───────────────────────────── plugins, skills, tools ─────────────────────────────

const installedCommit = (id) => readJson(path.join(CLAUDE_DIR, 'plugins', 'installed_plugins.json'), {}).plugins?.[id]?.[0]?.gitCommitSha ?? null;

/** The marketplace checkout's commit, when the plugin lives inside the marketplace repo itself (a relative source). */
function inRepoMarketplaceCommit(market, name) {
  const loc = readJson(path.join(CLAUDE_DIR, 'plugins', 'known_marketplaces.json'), {})[market]?.installLocation;
  if (!loc) return null;
  const entry = (readJson(path.join(loc, '.claude-plugin', 'marketplace.json'), {}).plugins ?? []).find((x) => x.name === name);
  if (typeof entry?.source !== 'string') return null;
  const r = spawn('git', ['-C', loc, 'rev-parse', 'HEAD'], { capture: true });
  return r.ok ? r.stdout.trim() : null;
}

/**
 * --force on an installed plugin: refresh its marketplace, scan the new source, then update.
 * `claude plugin update` goes by the version number, so a plugin that ships new commits under the
 * same version stays old; when its marketplace moved past the installed commit it is reinstalled
 * (its data folder is kept).
 */
async function updatePlugin(installedId, env) {
  const [name, market] = installedId.split('@');
  if (market) run('claude', ['plugin', 'marketplace', 'update', market]);
  if (!(await scanGate(`claude plugin install ${installedId}`, env))) return { ok: false, skipped: true };
  const r = run('claude', ['plugin', 'update', installedId]);
  if (!r.ok || r.dry || !market) return r;
  const head = inRepoMarketplaceCommit(market, name);
  const have = installedCommit(installedId);
  if (!head || !have || head === have) return r;
  log(`    ${c.dim(`same version number, but ${have.slice(0, 7)} → ${head.slice(0, 7)}: reinstall`)}`);
  const u = run('claude', ['plugin', 'uninstall', installedId, '--keep-data']);
  return u.ok ? run('claude', ['plugin', 'install', installedId, '--scope', 'user']) : u;
}

const versionParts = (v) => String(v ?? '0').split(/[.+-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
function isNewer(a, b) {
  const [x, y] = [versionParts(a), versionParts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

/**
 * One of my own mods, kept in this repo (marketplace "./mods"): its folder is copied to
 * ~/.claude/<marketplaceName> and the marketplace is added from there, so the mod keeps
 * working when this clone moves or goes. A copy already there is only replaced by a newer
 * version from the repo; a newer copy on the machine (one being worked on) is left alone.
 */
function syncOwnMod(p) {
  const from = path.join(ROOT, p.marketplace);
  const to = path.join(CLAUDE_DIR, p.marketplaceName);
  const listOf = (dir) => readJson(path.join(dir, '.claude-plugin', 'marketplace.json'), null);
  const repo = listOf(from);
  const entry = repo?.plugins?.find((x) => x.name === p.id);
  if (!entry) return { ok: false, error: `${p.id} is not in ${p.marketplace}/.claude-plugin/marketplace.json` };
  const here = listOf(to) ?? { ...repo, plugins: [] };
  const have = here.plugins?.find((x) => x.name === p.id);
  if (have && !isNewer(entry.version, have.version)) {
    if (isNewer(have.version, entry.version)) log(`    ${c.dim(`${pretty(to)} has ${p.id} ${have.version}, newer than the repo's ${entry.version}: kept`)}`);
    return { ok: true, path: to };
  }
  log(`    ${c.dim(`copy ${p.marketplace}/${p.id} ${entry.version} → ${pretty(to)}`)}`);
  if (OPTS.dryRun) return { ok: true, path: to };
  fs.rmSync(path.join(to, p.id), { recursive: true, force: true });
  fs.cpSync(path.join(from, p.id), path.join(to, p.id), { recursive: true });
  here.plugins = [...(here.plugins ?? []).filter((x) => x.name !== p.id), entry];
  fs.mkdirSync(path.join(to, '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(to, '.claude-plugin', 'marketplace.json'), JSON.stringify(here, null, 2) + '\n');
  return { ok: true, path: to };
}

async function doPlugins(manifest, env) {
  const own = manifest.plugins.filter((p) => p.marketplace.startsWith('./')).length;
  heading('Plugins', own ? `${manifest.plugins.length - own} from their GitHub marketplaces, ${own} of my own from this repo` : `${manifest.plugins.length} from their GitHub marketplaces`);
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
    let source = p.marketplace;
    if (p.marketplace.startsWith('./')) {
      const s = syncOwnMod(p);
      if (!s.ok) { record('plugins', p.id, 'failed', s.error); continue; }
      source = s.path;
    }
    if (there) {
      const installedId = ids.find((id) => id.split('@')[0] === p.id);
      const r = await updatePlugin(installedId, env);
      record('plugins', p.id, r.skipped ? 'skipped' : outcome(r), r.skipped ? 'flagged by SkillSpector, not updated' : 'update');
      continue;
    }
    if (!markets.has(p.marketplaceName)) {
      const m = run('claude', ['plugin', 'marketplace', 'add', source]);
      if (!m.ok) { record('plugins', p.id, 'failed', `could not add marketplace ${p.marketplace}`); continue; }
      markets.add(p.marketplaceName);
    }
    // The marketplace is known now, so the gate can find the plugin's own source and scan it.
    if (!(await scanGate(`claude plugin install ${fullId}`, env))) {
      record('plugins', p.id, 'skipped', 'flagged by SkillSpector, not installed');
      continue;
    }
    record('plugins', p.id, outcome(run('claude', ['plugin', 'install', fullId, '--scope', 'user'])));
  }
}

async function doSkills(manifest, env) {
  const total = manifest.skills.reduce((n, s) => n + s.skills.length, 0);
  heading('Skills', `${total} from ${manifest.skills.length} repos via the skills CLI`);
  for (const src of manifest.skills) await installSkillSource('skills', src, env, true);
}

/** Settings hook entries running exactly `command` (a tool's own registration, without our prefix). */
function plainHookCount(command) {
  const s = readJson(path.join(CLAUDE_DIR, 'settings.json'), {});
  return Object.values(s.hooks ?? {}).flat().flatMap((e) => e.hooks ?? []).filter((h) => h.command === command).length;
}

/**
 * A tool hook that needs a prefix (setup.json `hardenHook`): its installer only knows the plain command,
 * so after every run it may add the plain entry again. Keep one entry, prefixed.
 */
function hardenHook(t) {
  const hh = t.hardenHook;
  if (!hh || OPTS.dryRun) return;
  const file = path.join(CLAUDE_DIR, 'settings.json');
  let s;
  try { s = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; }
  const want = `${hh.prefix} ${hh.command}`;
  let kept = false;
  let changed = false;
  for (const ev of Object.keys(s.hooks ?? {})) {
    for (const e of s.hooks[ev]) {
      e.hooks = (e.hooks ?? []).flatMap((h) => {
        if (h.command !== want && h.command !== hh.command) return [h];
        if (kept) { changed = true; return []; }
        kept = true;
        if (h.command === want) return [h];
        changed = true;
        return [{ ...h, command: want }];
      });
    }
    s.hooks[ev] = s.hooks[ev].filter((e) => e.hooks.length);
  }
  if (!changed) return;
  backupSettings(file);
  fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n');
  log(`    ${sym.ok} ${c.dim(`hook runs as: ${want}`)}`);
}

/** The `allowed-tools` line in a skill's frontmatter, if there is one. */
function allowedToolsLine(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
  const lines = text.split('\n');
  if (lines[0].trim() !== '---') return null;
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  const at = lines.findIndex((l, i) => i > 0 && i < end && l.startsWith('allowed-tools:'));
  return end > 0 && at > 0 ? { lines, at } : null;
}

/**
 * A skill's `allowed-tools` line lets its commands run without a permission prompt. Where a
 * tool's skill pre-approves more than it should (playwright-cli: `run-code`, `npx playwright`),
 * the line is taken out, so those commands ask like any other.
 */
function stripAllowedTools(t) {
  if (!t.stripAllowedTools) return;
  const file = path.join(CLAUDE_DIR, t.stripAllowedTools);
  if (OPTS.dryRun) { log(`    ${c.dim(`then remove allowed-tools from ${pretty(file)}`)}`); return; }
  const found = allowedToolsLine(file);
  if (!found) return;
  found.lines.splice(found.at, 1);
  fs.writeFileSync(file, found.lines.join('\n'));
  log(`    ${c.dim(`allowed-tools removed from ${pretty(file)}: its commands ask first`)}`);
}

function doTools(manifest, env) {
  heading('Tools', 'with their own installers (skills + agents + hooks), not scanned: read them');
  for (const t of manifest.tools) {
    if (hasPath(t.detect) && !OPTS.force) { hardenHook(t); stripAllowedTools(t); record('tools', t.id, 'present'); continue; }
    if (t.type === 'npx') {
      if (!env.npx && !OPTS.dryRun) { record('tools', t.id, 'failed', 'npx not found'); continue; }
      // Run from the home folder so the tool's own installer cannot mistake this repo for a project to install into.
      const r = run('npx', ['-y', `${t.package}@latest`, ...t.args], { cwd: t.cwd ? path.resolve(expandHome(t.cwd)) : HOME, env: t.env });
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
      recordTool(t, run(bash ?? 'bash', [script, ...t.args], { cwd: HOME, env: t.env }));
      hardenHook(t);
    } else if (t.type === 'npm-global') {
      if (!env.npm && !OPTS.dryRun) { record('tools', t.id, 'failed', 'npm not found'); continue; }
      // A fixed version, never @latest: a new one is reviewed first, then pinned in setup.json.
      let r = run('npm', ['install', '-g', `${t.package}@${t.version}`]);
      for (const cmd of t.after ?? []) {
        if (!r.ok) break;
        r = run(cmd[0], cmd.slice(1), { cwd: HOME, env: t.env });
      }
      if (r.ok) stripAllowedTools(t);
      recordTool(t, r);
    } else {
      record('tools', t.id, 'failed', `unknown tool type ${t.type}`);
    }
  }
}

// ───────────────────────────── MCP servers ─────────────────────────────

// Claude Code keeps user-scoped MCP servers in .claude.json: in the config dir when
// CLAUDE_CONFIG_DIR is set, else in the home folder.
const CLAUDE_JSON = process.env.CLAUDE_CONFIG_DIR ? path.join(CLAUDE_DIR, '.claude.json') : path.join(HOME, '.claude.json');
const userMcpServer = (name) => readJson(CLAUDE_JSON, {}).mcpServers?.[name] ?? null;

/** What a server runs: a pinned npm package through npx (behind cmd /c on Windows, where npx is a .cmd). */
function mcpCommand(s) {
  const npx = ['npx', '-y', `${s.package}@${s.version}`, ...(s.args ?? [])];
  return IS_WIN ? ['cmd', '/c', ...npx] : npx;
}

/** Whether the registered server runs exactly what setup.json says, with the same env. */
function mcpMatches(s, have) {
  if (!have) return false;
  const ran = JSON.stringify([have.command, ...(have.args ?? [])]) === JSON.stringify(mcpCommand(s));
  return ran && JSON.stringify(have.env ?? {}) === JSON.stringify(s.env ?? {});
}

function doMcp(manifest, env) {
  const servers = manifest.mcpServers ?? [];
  heading('MCP servers', `${servers.length} for your user, each on a pinned version (read before pinning, not scanned)`);
  for (const s of servers) {
    const have = userMcpServer(s.name);
    const same = mcpMatches(s, have);
    if (have && (same || !OPTS.force)) { record('mcp', s.name, 'present', same ? '' : 'differs from setup.json (--force replaces it)'); continue; }
    if (!env.claude && !OPTS.dryRun) { record('mcp', s.name, 'failed', 'Claude Code CLI not found'); continue; }
    if (have) {
      const r = run('claude', ['mcp', 'remove', s.name, '--scope', 'user']);
      if (!r.ok) { record('mcp', s.name, 'failed', 'could not remove the old entry'); continue; }
    }
    const envArgs = Object.entries(s.env ?? {}).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
    record('mcp', s.name, outcome(run('claude', ['mcp', 'add', '--scope', 'user', s.name, ...envArgs, '--', ...mcpCommand(s)])));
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

  heading('Guard');
  line(tally(Boolean(env.skillspector)), manifest.guard.cli.id, env.skillspector ? '' : 'uv tool install …');
  for (const src of manifest.guard.skills) for (const s of src.skills) line(tally(hasSkill(s)), s, src.source);
  for (const h of manifest.guard.hooks) line(tally(hookInstalled(h)), h.id, `${h.event} ${h.matcher}`);

  heading('Plugins');
  const ids = installedPluginIds(env.claude);
  for (const p of manifest.plugins) {
    const id = ids.find((i) => i.split('@')[0] === p.id);
    line(tally(Boolean(id)), p.id, id ?? '');
  }

  heading('Skills');
  for (const src of manifest.skills) for (const s of src.skills) line(tally(hasSkill(s)), s, src.source);

  heading('Tools');
  for (const t of manifest.tools) {
    line(tally(hasPath(t.detect)), t.id);
    if (t.stripAllowedTools && allowedToolsLine(path.join(CLAUDE_DIR, t.stripAllowedTools))) {
      tally(false);
      log(`    ${sym.warn} ${c.yellow('its skill still pre-approves its commands (allowed-tools)')} ${c.dim('(run node install.mjs --only tools to fix it)')}`);
    }
    if (t.hardenHook && plainHookCount(t.hardenHook.command)) {
      tally(false);
      log(`    ${sym.warn} ${c.yellow(`hook runs without ${t.hardenHook.prefix}`)} ${c.dim('(run node install.mjs --only tools to fix it)')}`);
    }
  }

  heading('MCP servers');
  for (const s of manifest.mcpServers ?? []) {
    const have = userMcpServer(s.name);
    line(tally(Boolean(have)), s.name, have && !mcpMatches(s, have) ? 'differs from setup.json' : `${s.package}@${s.version}`);
  }

  const legacy = manifest.retired.filter((r) => hasSkill(r.name));
  if (legacy.length) {
    heading('Legacy', 'still installed here, retired upstream');
    for (const r of legacy) log(`  ${sym.warn} ${r.name.padEnd(30)} ${c.dim(r.replacedBy ? `→ now in ${r.replacedBy}` : r.note)}`);
  }

  log(`\n  ${missing ? c.yellow(`${missing} item(s) missing or different`) + c.dim(' — run without --check to install') : c.green('Everything from setup.json is installed.')}\n`);
}

// ───────────────────────────── main ─────────────────────────────

async function confirm(question, defaultYes = true) {
  if (OPTS.yes || OPTS.dryRun) return true;
  if (!process.stdin.isTTY) fail('no terminal to ask for confirmation; run again with --yes');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(question)).trim().toLowerCase();
  rl.close();
  if (answer === '') return defaultYes;
  return ['y', 'yes', 'j', 'ja'].includes(answer);
}

async function main() {
  OPTS = parseArgs(process.argv.slice(2));
  if (OPTS.help) { log(HELP); return; }

  const [major] = process.versions.node.split('.').map(Number);
  if (major < 18) fail(`Node 18 or newer is needed (found ${process.versions.node})`);

  const manifest = readJson(path.join(ROOT, 'setup.json'), null);
  if (!manifest) fail('cannot read setup.json next to install.mjs');

  const env = {
    claude: which('claude'), git: which('git'), npx: which('npx'), npm: which('npm'), uv: which('uv'),
    skillspector: which(manifest.guard.cli.command),
  };

  log(`\n  ${c.bold(c.accent('claude-setup'))}  ${c.dim('·')}  ${c.dim(manifest.repo)}`);
  log(`  ${c.dim('config dir')}  ${pretty(CLAUDE_DIR)}`);
  log(`  ${c.dim('tools     ')}  claude ${env.claude ? sym.ok : sym.miss}   git ${env.git ? sym.ok : sym.miss}   npx ${env.npx ? sym.ok : sym.miss}   uv ${env.uv ? sym.ok : sym.miss}   skillspector ${env.skillspector ? sym.ok : sym.miss}`);

  if (OPTS.check) return doCheck(manifest, env);

  const sections = SECTIONS.filter((s) => (!OPTS.only || OPTS.only.includes(s)) && !OPTS.skip.includes(s));
  if (!env.claude && !OPTS.dryRun && sections.includes('plugins')) {
    log(`\n  ${sym.warn} ${c.yellow('Claude Code is not on PATH.')} Install it first: ${c.cyan('https://claude.com/claude-code')}`);
  }

  const skillCount = manifest.skills.reduce((n, s) => n + s.skills.length, 0);
  const plan = {
    settings: 'model, effort, theme & co. merged into settings.json (backup first)',
    guard: `${manifest.guard.cli.id} CLI, ${manifest.guard.skills.flatMap((s) => s.skills).join(', ')}, ${manifest.guard.hooks.map((h) => h.id).join(', ')} hook`,
    plugins: manifest.plugins.map((p) => p.id).join(', '),
    skills: `${skillCount} skills from ${manifest.skills.length} repos`,
    tools: manifest.tools.map((t) => t.id).join(', '),
    mcp: (manifest.mcpServers ?? []).map((s) => `${s.name} (${s.package}@${s.version})`).join(', ') || 'none',
  };
  log('');
  for (const s of sections) log(`  ${c.accent(s.padEnd(9))} ${plan[s]}`);
  if (OPTS.scan && (sections.includes('plugins') || sections.includes('skills'))) {
    log(`\n  ${c.dim('Every plugin and skill is scanned with SkillSpector first; flagged ones are only installed if you say yes')}${OPTS.yes ? c.dim(' (with --yes they are skipped)') : ''}${c.dim('.')}`);
  }
  if (OPTS.dryRun) log(`\n  ${c.yellow('dry run')} ${c.dim('— nothing will be changed')}`);
  log('');

  if (!(await confirm(`  Install now? ${c.dim('[Y/n]')} `))) { log('  Cancelled.'); return; }

  if (sections.includes('settings')) doSettings(manifest);
  if (sections.includes('guard')) await doGuard(manifest, env);
  if (sections.includes('plugins')) await doPlugins(manifest, env);
  if (sections.includes('skills')) await doSkills(manifest, env);
  if (sections.includes('tools')) doTools(manifest, env);
  if (sections.includes('mcp')) doMcp(manifest, env);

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
