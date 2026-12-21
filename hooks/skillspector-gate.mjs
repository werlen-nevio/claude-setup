#!/usr/bin/env node
/**
 * skillspector-gate: Claude Code PreToolUse hook (matcher Bash|PowerShell)
 *
 * Before a command adds a skill or plugin, this hook scans what would be installed with
 * NVIDIA SkillSpector (static scan, no LLM, nothing from the target is executed). A
 * complete SAFE scan lets the command through. Anything else (CAUTION, DO_NOT_INSTALL,
 * an incomplete scan, a scan error, a source it cannot resolve) turns into a confirmation
 * prompt that shows the score and the top findings, so nothing new lands unchecked.
 *
 * Detected commands and what gets scanned:
 *   npx|bunx|pnpm dlx skills add <src> [-s names]  each skill folder (SKILL.md) that would be installed
 *   claude plugin install <plugin>[@<marketplace>] the plugin's own source, as the marketplace lists it
 *   git clone <url> into a skills/agents/commands/hooks/plugins folder    the cloned repo
 *   cp|mv|ln|Copy-Item|Move-Item|New-Item|robocopy|xcopy into such a folder the copied source
 * `claude plugin marketplace add` only adds a catalog, so it is not scanned; the install is.
 *
 * Every other command passes through untouched. Needs Node 18+, git and `skillspector`
 * on PATH (uv tool install --python 3.13 git+https://github.com/NVIDIA/SkillSpector.git).
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const HOME = os.homedir();
const IS_WIN = process.platform === 'win32';
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR ? path.resolve(process.env.CLAUDE_CONFIG_DIR) : path.join(HOME, '.claude');
const CACHE_DIR = path.join(CLAUDE_DIR, 'cache', 'skillspector-gate');
const CACHE_TTL_MS = 30 * 60 * 1000;
// SkillSpector gets its own budget so a large source ends with a partial report instead of
// being killed; the hard timeout is the backstop. Both fit the hook's 900 s timeout with git.
const SCAN_BUDGET_SECONDS = 540;
const SCAN_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_SKILLS = 25;
const SKILL_DIR_RE = /(?:\.claude|\.agents)[\\/]+(?:skills|agents|commands|hooks|plugins)(?:[\\/]|\b)/i;
const PREFILTER_RE = /\bskills(?:@\S*)?\s+(?:add|install)\b|\bclaude(?:\.exe)?\s+plugins?\s+(?:install|i)\b|(?:\.claude|\.agents)[\\/]+(?:skills|agents|commands|hooks|plugins)/i;
const SEVERITY_RANK = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 };

// ───────────────────────────── io ─────────────────────────────

function readInput() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8')); } catch { return null; }
}

function finish(decision, reason, context) {
  const out = { hookSpecificOutput: { hookEventName: 'PreToolUse' } };
  if (decision) {
    out.hookSpecificOutput.permissionDecision = decision;
    out.hookSpecificOutput.permissionDecisionReason = reason;
  }
  if (context) out.hookSpecificOutput.additionalContext = context;
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

// ───────────────────────────── parsing ─────────────────────────────

/** Drops heredoc and PowerShell here-string bodies: they are file contents, not commands. */
function stripHeredocs(cmd) {
  const out = [];
  let end = null;
  for (const line of cmd.split(/\r?\n/)) {
    if (end) { if (end.test(line)) end = null; continue; }
    out.push(line);
    const here = line.match(/<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1/);
    if (here) end = new RegExp(`^\\s*${here[2]}\\s*$`);
    else if (/@(['"])\s*$/.test(line)) end = new RegExp(`^${line.trim().slice(-1)}@`);
  }
  return out.join('\n');
}

/** Splits a command line at ; | & and newlines that are outside quotes. */
function segmentsOf(cmd) {
  const out = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      cur += ch;
      if (ch === quote && !(quote === '"' && cmd[i - 1] === '\\')) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === '&' && (cmd[i - 1] === '>' || cmd[i - 1] === '<' || cmd[i + 1] === '>')) {
      cur += ch; // part of a redirection: 2>&1, &>file
    } else if (';|&\n'.includes(ch)) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function tokenize(segment) {
  const tokens = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(segment))) tokens.push({ text: m[1] ?? m[2] ?? m[3], quoted: m[3] === undefined });
  // Leave out redirections (2>&1, >/dev/null, > log, 2> err): they are not arguments.
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const { text, quoted } = tokens[i];
    if (!quoted && /^(\d*|&)?(>>?|<)/.test(text)) {
      if (/^(\d*|&)?(>>?|<)&?$/.test(text)) i++; // the operator stands alone: its target is the next token
      continue;
    }
    out.push(text);
  }
  return out;
}

const base = (t) => path.basename(String(t)).toLowerCase().replace(/\.(exe|cmd|ps1|bat)$/, '');

/**
 * First positional argument from index i on, skipping flags and their values: one value for
 * valueFlags, every value up to the next flag for multiFlags (`-s a b c`).
 */
function firstPositional(tokens, i, valueFlags, multiFlags = new Set()) {
  let skip = 0; // 0 = none, 1 = one value, Infinity = until the next flag
  for (let j = i; j < tokens.length; j++) {
    const t = tokens[j];
    if (t.startsWith('-')) {
      const name = t.split('=')[0].toLowerCase();
      skip = t.includes('=') ? 0 : multiFlags.has(name) ? Infinity : valueFlags.has(name) ? 1 : 0;
      continue;
    }
    if (skip > 0) { skip--; continue; }
    return { value: t, index: j };
  }
  return null;
}

function positionals(tokens, from, valueFlags) {
  const out = [];
  for (let j = from; j < tokens.length;) {
    const p = firstPositional(tokens, j, valueFlags);
    if (!p) break;
    out.push(p.value);
    j = p.index + 1;
  }
  return out;
}

function flagValue(tokens, names) {
  for (let j = 0; j < tokens.length; j++) {
    const t = tokens[j].toLowerCase();
    for (const n of names) {
      if (t === n && tokens[j + 1]) return tokens[j + 1];
      if (t.startsWith(n + ':') || t.startsWith(n + '=')) return tokens[j].slice(n.length + 1);
    }
  }
  return null;
}

/** Values after a multi-value flag such as `-s a b c`, up to the next flag. */
function multiValues(tokens, from, names) {
  const out = [];
  for (let j = from; j < tokens.length; j++) {
    if (!names.has(tokens[j].toLowerCase())) continue;
    for (let k = j + 1; k < tokens.length && !tokens[k].startsWith('-'); k++) out.push(...tokens[k].split(','));
  }
  return out.filter(Boolean);
}

const SKILL_NAME_FLAGS = new Set(['-s', '--skill', '--skills']);
const SKILLS_MULTI_FLAGS = new Set(['-s', '--skill', '--skills', '-a', '--agent', '--agents']);
const GIT_CLONE_FLAGS = new Set(['--depth', '-b', '--branch', '-o', '--origin', '--filter', '-c', '--config',
  '--reference', '--reference-if-able', '--separate-git-dir', '-j', '--jobs', '-u', '--upload-pack',
  '--template', '--shallow-since', '--shallow-exclude', '--server-option', '--bundle-uri']);

/** Returns the install requests a command makes: [{ kind, source, label, skills? }]. */
const SHELL_PREFIXES = new Set(['do', 'then', 'else', 'elif', '{', '(', '!', 'time', 'sudo', 'command', 'exec', 'nohup', 'env']);

function findInstalls(rawCommand) {
  const found = [];
  const command = stripHeredocs(rawCommand);
  let cd = null; // the folder a `cd` earlier in the command moved to: relative sources after it start there
  const push = (inst) => found.push({ ...inst, cd });
  for (const seg of segmentsOf(command)) {
    // Shell keywords and wrappers before the command (`do cp …` in a loop, `then mv …`, `sudo cp …`) are not the verb.
    const all = tokenize(seg);
    let k = 0;
    while (k < all.length - 1 && SHELL_PREFIXES.has(all[k].toLowerCase())) k++;
    const t = all.slice(k);
    const b = t.map(base);
    if (['cd', 'pushd', 'set-location', 'sl', 'chdir'].includes(b[0])) {
      const p = positionals(t, 1, new Set(['-path', '-literalpath']))[0] ?? flagValue(t, ['-path', '-literalpath']);
      if (p) cd = cd && !/^([a-zA-Z]:|[\\/~]|\$)/.test(p) ? path.join(cd, p) : p;
      continue;
    }
    // `… install --help` only prints usage and installs nothing.
    const asksHelp = (from) => t.slice(from).some((x) => x === '-h' || x === '--help');

    // skills CLI: npx skills add <src>, npx skills@latest add <src>, skills add <src>
    for (let i = 0; i < t.length - 1; i++) {
      if (/^skills(@.*)?$/.test(b[i]) && /^(add|install)$/.test(t[i + 1]) && !asksHelp(i + 2)) {
        const p = firstPositional(t, i + 2, new Set(), SKILLS_MULTI_FLAGS);
        const skills = multiValues(t, i + 2, SKILL_NAME_FLAGS);
        push({ kind: 'skills-add', source: p?.value ?? null, skills, label: `skills add ${p?.value ?? '?'}` });
      }
    }

    // claude plugin install <plugin>[@<marketplace>]
    const ci = b.findIndex((x) => x === 'claude');
    if (ci >= 0 && /^plugins?$/.test(t[ci + 1] ?? '') && /^(install|i)$/.test(t[ci + 2] ?? '') && !asksHelp(ci + 3)) {
      const p = firstPositional(t, ci + 3, new Set(['--scope', '-s']));
      push({ kind: 'plugin', source: p?.value ?? null, label: `plugin ${p?.value ?? '?'}` });
    }

    // git clone <url> into a skills/plugins folder (the whole command counts, so `cd ~/.claude/skills && git clone` is caught)
    const gi = b.indexOf('git');
    if (gi >= 0 && t[gi + 1] === 'clone' && SKILL_DIR_RE.test(command)) {
      const p = firstPositional(t, gi + 2, GIT_CLONE_FLAGS);
      if (p) push({ kind: 'source', source: p.value, label: `git clone ${p.value}` });
    }

    // copy / move / link into a skills folder
    if (!SKILL_DIR_RE.test(seg)) continue;
    const verb = b[0];
    let src = null;
    let dest = null;
    if (['cp', 'mv', 'ln', 'xcopy', 'robocopy'].includes(verb)) {
      const pos = positionals(t, 1, new Set(['-t', '--target-directory']));
      if (pos.length >= 2) [src, dest] = ['robocopy', 'xcopy'].includes(verb) ? [pos[0], pos[1]] : [pos[0], pos[pos.length - 1]];
    } else if (['copy-item', 'move-item', 'cpi', 'copy', 'move', 'mi'].includes(verb)) {
      const pos = positionals(t, 1, new Set(['-path', '-literalpath', '-destination', '-filter', '-include', '-exclude']));
      src = flagValue(t, ['-path', '-literalpath']) ?? pos[0] ?? null;
      dest = flagValue(t, ['-destination']) ?? pos[1] ?? pos[0] ?? null;
    } else if (verb === 'new-item' && /symboliclink|junction/i.test(seg)) {
      src = flagValue(t, ['-target', '-value']);
      dest = flagValue(t, ['-path']) ?? seg;
    }
    if (src && dest && SKILL_DIR_RE.test(dest)) push({ kind: 'copy', source: src, label: `${verb} ${src}` });
  }
  return found;
}

// ───────────────────────────── source resolution ─────────────────────────────

function localPath(p, cwd) {
  let s = p.replace(/^\$HOME\b|^\$env:USERPROFILE\b|^%USERPROFILE%/i, HOME).replace(/^~(?=$|[\\/])/, HOME);
  if (IS_WIN) s = s.replace(/^\/([a-zA-Z])(?=\/|$)/, '$1:');
  return path.resolve(cwd || process.cwd(), s);
}

/** Turns a source string into { url, ref?, sub? } | { dir } | { error }. */
function resolveSource(source, cwd, { localOnly = false } = {}) {
  if (!source) return { error: 'could not read the source from the command' };
  if (localOnly) {
    // cp/mv/ln/Copy-Item copy from disk: a path like hooks/x.mjs is never owner/repo on GitHub.
    if (/\$[{\w(]|%\w+%/.test(source.replace(/^\$HOME\b|^\$env:USERPROFILE\b|^%USERPROFILE%/i, ''))) return { error: `the source "${source}" holds a variable the gate cannot read` };
    const lp = localPath(source, cwd);
    return fs.existsSync(lp) ? { dir: lp } : { error: `local source "${source}" not found (looked in ${lp})` };
  }
  const s = source.replace(/^github:/i, '');
  const ssh = s.match(/^git@github\.com:([^/]+)\/(.+?)(?:\.git)?$/i);
  if (ssh) return { url: `https://github.com/${ssh[1]}/${ssh[2]}` };
  const gh = s.match(/^https?:\/\/github\.com\/([^/\s]+)\/([^/\s#?]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*?))?)?\/?$/i);
  if (gh) return { url: `https://github.com/${gh[1]}/${gh[2]}`, ref: gh[3], sub: gh[4] };
  if (/^(https?|git|ssh):\/\//i.test(s)) return { url: s };
  const lp = localPath(s, cwd);
  if (fs.existsSync(lp)) return { dir: lp };
  const short = s.match(/^([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(.+?))?(?:@[\w.-]+)?$/);
  if (short && !/^\.+$/.test(short[1])) return { url: `https://github.com/${short[1]}/${short[2]}`, sub: short[3] };
  return { error: `unknown source "${source}"` };
}

function marketplaces() {
  try { return JSON.parse(fs.readFileSync(path.join(CLAUDE_DIR, 'plugins', 'known_marketplaces.json'), 'utf8')); } catch { return {}; }
}

/** claude plugin install <name>[@<marketplace>] → the plugin's own source. */
function resolvePlugin(spec) {
  if (!spec) return { error: 'could not read the plugin name from the command' };
  const [name, market] = spec.split('@');
  const known = marketplaces();
  for (const m of market ? [market] : Object.keys(known)) {
    const loc = known[m]?.installLocation;
    if (!loc) continue;
    let manifest;
    try { manifest = JSON.parse(fs.readFileSync(path.join(loc, '.claude-plugin', 'marketplace.json'), 'utf8')); } catch { continue; }
    const entry = (manifest.plugins ?? []).find((p) => p.name === name);
    if (!entry) continue;
    const src = entry.source;
    if (typeof src === 'string') return { dir: path.resolve(loc, src) };
    if (src?.source === 'github' && src.repo) return { url: `https://github.com/${src.repo}`, ref: src.sha ?? src.ref, sub: src.path };
    if ((src?.source === 'url' || src?.source === 'git-subdir') && src.url) return { url: src.url, ref: src.sha ?? src.ref, sub: src.path };
    return { error: `plugin "${name}" uses a source type the gate cannot scan (${src?.source ?? typeof src})` };
  }
  return { error: market
    ? `marketplace "${market}" is not added yet or has no plugin "${name}" (add the marketplace in its own command first, so the gate can find the plugin)`
    : `no known marketplace lists plugin "${name}"` };
}

// ───────────────────────────── fetching ─────────────────────────────

const git = (args) => spawnSync('git', args, { encoding: 'utf8', timeout: 180000, windowsHide: true }).status === 0;

/** Shallow checkout of url@ref into a temp dir: { dir, cleanup } | { error }. */
function fetchRepo(url, ref) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'skillspector-gate-'));
  const cleanup = () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } };
  const ok = git(['init', '-q', tmp]) && git(['-C', tmp, 'remote', 'add', 'origin', url])
    && git(['-C', tmp, 'fetch', '-q', '--depth', '1', 'origin', ref || 'HEAD'])
    && git(['-C', tmp, '-c', 'core.symlinks=false', 'checkout', '-q', 'FETCH_HEAD']);
  if (!ok) { cleanup(); return { error: `could not fetch ${url}${ref ? ` at ${ref}` : ''}` }; }
  return { dir: tmp, cleanup };
}

const frontmatterName = (file) => {
  try { return fs.readFileSync(file, 'utf8').slice(0, 4000).match(/^name:\s*["']?([^"'\r\n]+)/m)?.[1].trim() ?? null; } catch { return null; }
};

/** Skill folders (with a SKILL.md) under root, as the skills CLI would find them; filtered by -s names. */
function findSkillDirs(root, names) {
  const wanted = names.filter((n) => n !== '*').map((n) => n.toLowerCase());
  const out = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    if (entries.some((e) => e.isFile() && e.name === 'SKILL.md')) {
      const name = frontmatterName(path.join(dir, 'SKILL.md')) ?? path.basename(dir);
      if (!wanted.length || wanted.includes(name.toLowerCase()) || wanted.includes(path.basename(dir).toLowerCase())) out.push({ name, dir });
      return;
    }
    if (depth >= 5) return;
    for (const e of entries) if (e.isDirectory() && !['.git', 'node_modules'].includes(e.name)) walk(path.join(dir, e.name), depth + 1);
  };
  walk(root, 0);
  return out;
}

// ───────────────────────────── scanning ─────────────────────────────

function summarize(report) {
  const ra = report.risk_assessment ?? {};
  const comp = report.analysis_completeness ?? {};
  const groups = new Map();
  for (const i of report.issues ?? []) {
    const key = `${i.id}|${i.severity}`;
    const g = groups.get(key) ?? { id: i.id, severity: i.severity, pattern: i.pattern ?? i.category, count: 0, loc: i.location ?? {} };
    g.count++;
    groups.set(key, g);
  }
  const top = [...groups.values()]
    .sort((a, b) => (SEVERITY_RANK[b.severity] ?? 0) - (SEVERITY_RANK[a.severity] ?? 0) || b.count - a.count)
    .slice(0, 5)
    .map((g) => `${g.id} ${g.severity}${g.count > 1 ? ` ×${g.count}` : ''} (${g.pattern}) e.g. ${g.loc.file ?? '?'}${g.loc.start_line ? `:${g.loc.start_line}` : ''}`);
  return {
    score: ra.score, severity: ra.severity, recommendation: ra.recommendation,
    complete: comp.is_complete !== false, coverage: comp.coverage_percent, count: (report.issues ?? []).length, top,
  };
}

/**
 * Content hash of everything under p (relative paths, so a fresh temp checkout of the same commit
 * matches): an edited source is never served from the cache. Files over 8 MB count by size only.
 */
function fingerprint(p) {
  const h = crypto.createHash('sha256');
  let n = 0;
  const walk = (f) => {
    if (n++ > 20000) return;
    let st;
    try { st = fs.lstatSync(f); } catch { return; }
    h.update(`${path.relative(p, f).replace(/\\/g, '/')}|${st.size}|`);
    if (st.isFile() && st.size <= 8 * 1024 * 1024) { try { h.update(fs.readFileSync(f)); } catch { /* unreadable */ } }
    h.update('\n');
    if (st.isDirectory()) for (const e of fs.readdirSync(f).sort()) if (e !== '.git' && e !== 'node_modules') walk(path.join(f, e));
  };
  walk(p);
  return h.digest('hex');
}

function scanDir(label, dir, cacheId) {
  const key = crypto.createHash('sha256').update(`${cacheId}|${fingerprint(dir)}`).digest('hex').slice(0, 16);
  const cacheFile = path.join(CACHE_DIR, `${key}.json`);
  const reportFile = path.join(CACHE_DIR, `${key}.report.json`);
  try {
    const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (Date.now() - cached.time < CACHE_TTL_MS) return { ...cached.result, label };
  } catch { /* no cache */ }

  const r = spawnSync('skillspector', ['scan', '--no-llm', '--format', 'json', '--', dir], {
    encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: SCAN_TIMEOUT_MS, windowsHide: true,
    env: { SKILLSPECTOR_MAX_WORKFLOW_SECONDS: String(SCAN_BUDGET_SECONDS), ...process.env },
  });
  if (r.error?.code === 'ENOENT') return { label, error: 'skillspector is not installed (uv tool install --python 3.13 git+https://github.com/NVIDIA/SkillSpector.git)' };
  if (r.error?.code === 'ETIMEDOUT') return { label, error: `the scan did not finish in ${SCAN_TIMEOUT_MS / 60000} minutes (large source); review it with skill-inspector` };
  if (r.error) return { label, error: `scan failed: ${r.error.message}` };
  let report;
  try { report = JSON.parse(r.stdout); } catch {
    return { label, error: `scan failed (exit ${r.status}): ${(r.stderr || '').trim().split('\n').slice(-2).join(' ').slice(0, 300)}` };
  }
  const result = { label, ...summarize(report), reportFile };
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(reportFile, r.stdout);
    fs.writeFileSync(cacheFile, JSON.stringify({ time: Date.now(), result }));
  } catch { /* cache is best effort */ }
  return result;
}

/** Scans what an install request would put on disk; returns one result per scanned folder. */
function scanInstall(inst, hookCwd) {
  const cwd = inst.cd ? localPath(inst.cd, hookCwd) : hookCwd;
  const target = inst.kind === 'plugin' ? resolvePlugin(inst.source)
    : resolveSource(inst.source, cwd, { localOnly: inst.kind === 'copy' });
  if (target.error) return [{ label: inst.label, error: target.error }];

  const fetched = target.url ? fetchRepo(target.url, target.ref) : null;
  if (fetched?.error) return [{ label: inst.label, error: fetched.error }];
  try {
    const root = target.sub ? path.join(fetched?.dir ?? target.dir, target.sub) : (fetched?.dir ?? target.dir);
    if (!fs.existsSync(root)) return [{ label: inst.label, error: `${target.sub} not found in ${target.url}` }];
    const origin = target.url ? `${target.url}@${target.ref ?? 'HEAD'}` : target.dir;
    const idOf = (dir) => `${origin}#${path.relative(fetched?.dir ?? target.dir, dir).replace(/\\/g, '/')}`;

    if (inst.kind !== 'skills-add') return [scanDir(inst.label, root, idOf(root))];

    // skills CLI: scan the skill folders that get installed, not the whole repo (docs, CI and tests are noise).
    const skills = findSkillDirs(root, inst.skills ?? []);
    if (!skills.length) return [scanDir(inst.label, root, idOf(root))];
    const results = skills.slice(0, MAX_SKILLS).map((s) => scanDir(`${inst.label} › ${s.name}`, s.dir, idOf(s.dir)));
    if (skills.length > MAX_SKILLS) results.push({ label: inst.label, error: `${skills.length - MAX_SKILLS} more skill(s) not scanned (limit ${MAX_SKILLS}); pass -s <names>` });
    return results;
  } finally {
    fetched?.cleanup?.();
  }
}

// ───────────────────────────── main ─────────────────────────────

function main() {
  const input = readInput();
  const command = input?.tool_input?.command;
  if (typeof command !== 'string' || !PREFILTER_RE.test(command)) process.exit(0);

  let installs;
  try { installs = findInstalls(command); } catch { process.exit(0); }
  if (!installs.length) process.exit(0);

  const results = installs.flatMap((inst) => scanInstall(inst, input.cwd));
  const clean = (r) => !r.error && r.recommendation === 'SAFE' && r.complete;
  const line = (r) => r.error
    ? `• ${r.label}: NOT SCANNED, ${r.error}`
    : `• ${r.label}: ${r.score}/100 ${r.severity} → ${r.recommendation}${r.complete ? '' : ` (incomplete, ${r.coverage}% coverage)`}, ${r.count} finding(s)`
      + (r.top.length ? `\n    ${r.top.join('\n    ')}` : '') + `\n    report: ${r.reportFile}`;

  if (results.every(clean)) {
    finish(null, null, `SkillSpector gate: static scan passed.\n${results.map(line).join('\n')}`);
  }
  const flagged = results.filter((r) => !clean(r));
  const passed = results.length - flagged.length;
  const body = flagged.map(line).join('\n') + (passed ? `\n• ${passed} more scanned clean (SAFE)` : '');
  finish('ask',
    `SkillSpector gate: this command adds a skill or plugin that did not pass a clean static scan.\n${body}\n`
    + 'Static findings are often false positives: approve only after the skill-inspector review (read the flagged lines) says APPROVE or CAUTION.',
    `SkillSpector gate flagged this install. Run the skill-inspector review on the flagged source and give the user its verdict.\n${body}`);
}

try { main(); } catch (e) {
  // A bug in the gate must not silently wave an install through: ask instead.
  finish('ask', `SkillSpector gate error, install not checked: ${e?.message ?? e}`);
}
