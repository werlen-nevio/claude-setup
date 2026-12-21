#!/usr/bin/env node
/**
 * Compares this machine's Claude Code setup with setup.json, so the repo stays current.
 *
 *   node scripts/snapshot.mjs
 *
 * Lists plugins and skills that are installed here but not in setup.json (with the
 * source the skills CLI recorded, when there is one), and the reverse. Read-only:
 * it never edits setup.json, it tells you what to add.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = os.homedir();
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR ? path.resolve(process.env.CLAUDE_CONFIG_DIR) : path.join(HOME, '.claude');
const readJson = (f, fb) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } };

const manifest = readJson(path.join(ROOT, 'setup.json'), null);
if (!manifest) { console.error('cannot read setup.json'); process.exit(1); }

// What the repo knows about
const knownSkills = new Set([
  ...manifest.skills.flatMap((s) => s.skills),
  ...(manifest.guard?.skills ?? []).flatMap((s) => s.skills),
  ...manifest.tools.map((t) => t.id),
  ...manifest.retired.map((r) => r.name),
]);
const knownPlugins = new Set(manifest.plugins.map((p) => p.id));

// What this machine has
const skillsDir = path.join(CLAUDE_DIR, 'skills');
const localSkills = fs.existsSync(skillsDir)
  ? fs.readdirSync(skillsDir).filter((d) => fs.existsSync(path.join(skillsDir, d, 'SKILL.md')))
  : [];
const lock = readJson(path.join(HOME, '.agents', '.skill-lock.json'), { skills: {} }).skills ?? {};

const r = spawnSync('claude plugin list --json', { shell: true, encoding: 'utf8' });
let localPlugins = [];
try { localPlugins = JSON.parse(r.stdout).map((p) => p.id); } catch {
  localPlugins = Object.keys(readJson(path.join(CLAUDE_DIR, 'plugins', 'installed_plugins.json'), {}).plugins ?? {});
}

const newSkills = localSkills.filter((s) => !knownSkills.has(s));
// @builtin plugins ship with Claude Code itself, so they are not part of the setup.
const newPlugins = localPlugins.filter((id) => !id.endsWith('@builtin') && !knownPlugins.has(id.split('@')[0]));
const goneSkills = manifest.skills.flatMap((s) => s.skills.filter((n) => !localSkills.includes(n)));
const gonePlugins = manifest.plugins.filter((p) => !localPlugins.some((id) => id.split('@')[0] === p.id)).map((p) => p.id);

const section = (title, items, fmt = (x) => x) => {
  console.log(`\n${title}`);
  console.log(items.length ? items.map((i) => `  - ${fmt(i)}`).join('\n') : '  (none)');
};

console.log(`claude-setup snapshot  ·  ${CLAUDE_DIR}`);
section('Installed here, not in setup.json — skills:', newSkills, (s) => {
  const src = lock[s];
  return src?.sourceType === 'github' ? `${s}  ← ${src.source}` : `${s}  ← source unknown (add it by hand)`;
});
section('Installed here, not in setup.json — plugins:', newPlugins);
section('In setup.json, not installed here — skills:', goneSkills);
section('In setup.json, not installed here — plugins:', gonePlugins);
console.log('\nAdd new items to setup.json (skills[].skills or plugins[]), then commit.');
