<p align="center">
  <img src="assets/banner.svg" alt="My Claude Code setup: 136 skills, 9 plugins, 5 agents, 6 hooks and 10 connectors, installable with one command. An amethyst night sky with a ringed planet and a small observatory." width="100%">
</p>

<p align="center">
  <a href="#install"><img alt="Install: one command" src="https://img.shields.io/badge/install-one_command-A85FF1?style=flat-square"></a>
  <img alt="Windows, macOS, Linux" src="https://img.shields.io/badge/Windows_·_macOS_·_Linux-111418?style=flat-square">
  <img alt="Node 18+" src="https://img.shields.io/badge/node-18%2B-111418?style=flat-square&logo=node.js&logoColor=1FC79C">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-111418?style=flat-square"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#whats-inside">What's inside</a> ·
  <a href="#guard-every-skill-is-checked-first">Guard</a> ·
  <a href="#how-it-fits-together">How it fits together</a> ·
  <a href="#hooks">Hooks</a> ·
  <a href="#keeping-it-current">Keeping it current</a> ·
  <a href="docs/CATALOG.md">Full catalog</a>
</p>

This is the Claude Code setup I work with every day: the skills, plugins, subagents, hooks and settings, written down in one manifest ([`setup.json`](setup.json)) with an installer that rebuilds it on any machine.

Nothing third-party is copied into this repo. The installer pulls every plugin and skill **fresh from its original GitHub repo**, so you always get the current version and the authors keep the credit. Before it installs one, [NVIDIA SkillSpector](https://github.com/NVIDIA/SkillSpector) scans it. The only code that lives here is my own: two mods for Claude's interface in [`mods/`](mods).

## Install

**Windows** (PowerShell)

```powershell
irm https://raw.githubusercontent.com/werlen-nevio/claude-setup/main/install.ps1 | iex
```

**macOS / Linux** (or Git Bash on Windows)

```bash
curl -fsSL https://raw.githubusercontent.com/werlen-nevio/claude-setup/main/install.sh | bash
```

Both clone the repo to `~/claude-setup`, show the plan and ask before changing anything. Prefer to look first? Clone it yourself:

```bash
git clone https://github.com/werlen-nevio/claude-setup.git
cd claude-setup
node install.mjs --dry-run   # print every command, change nothing
node install.mjs             # install
```

**You need:** [Claude Code](https://claude.com/claude-code), [Node.js 18+](https://nodejs.org), git ([Git for Windows](https://git-scm.com) on Windows, which also brings the bash the App Store guard needs) and [uv](https://docs.astral.sh/uv/) for SkillSpector. Then restart Claude Code.

<details>
<summary><b>Installer options</b></summary>

| Option | What it does |
|---|---|
| `--check` | Shows what is installed and what is missing. Changes nothing. |
| `--dry-run` | Prints every command it would run. Changes nothing. |
| `--yes`, `-y` | Skips the confirmation question. Plugins and skills SkillSpector flags are skipped, not installed. |
| `--only <list>` | Runs only these sections: `settings`, `guard`, `plugins`, `skills`, `tools`, `mcp`. |
| `--skip <list>` | Leaves these sections out, e.g. `--skip settings`. |
| `--force` | Updates plugins, reinstalls skills and tools that are already there, and replaces an MCP server whose entry differs from `setup.json`. |
| `--no-scan` | Installs plugins and skills without the SkillSpector scan. |

The wrappers pass options through: `.\install.ps1 --check` or `./install.sh --only skills`.

The installer is idempotent: run it again and it only installs what is missing. It respects `CLAUDE_CONFIG_DIR`, backs up `settings.json` before it touches it, and only merges the preference keys from [`config/settings.json`](config/settings.json) — your hooks, permissions and other settings stay as they are.

</details>

<p align="center">
  <img src="assets/terminal.svg" alt="Terminal: the one-line installer clones the repo, shows the plan, then installs 9 plugins, 21 skills, 3 tools and an MCP server. 35 installed, 0 failed." width="100%">
</p>

## What's inside

<p align="center">
  <img src="assets/toolbox.svg" alt="Ten groups: Design and UI, Video and Motion, CAD and Hardware, Security research, Code understanding, App Store shipping, Focus, the claude.ai account, Claude's interface with 4 mods, and process and browser with Superpowers, Playwright CLI and Chrome DevTools" width="100%">
</p>

### Design & UI

| | What it does | From |
|---|---|---|
| **impeccable** | Design vocabulary for the agent: `/impeccable shape`, `critique`, `audit`, `polish`, `animate`, `bolder` … Comes with 5 review subagents and a design-detector hook. | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) |
| **design-taste-frontend** | The anti-slop frontend skill: company sites with one system, real imagery and a browser-checked finish gate. | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| **gpt-taste** · **high-end-visual-design** · **industrial-brutalist-ui** · **minimalist-ui** · **stitch-design-taste** · **design-taste-frontend-v1** | Opt-in style presets: GSAP-heavy editorial, high-end agency, industrial brutalist, warm minimalist, Google Stitch `DESIGN.md`, and the original v1. | [Leonxlnx/taste-skill-classics](https://github.com/Leonxlnx/taste-skill-classics) |
| **brandkit** · **image-to-code** · **imagegen-frontend-web** · **imagegen-frontend-mobile** | Generate the design image first, then build from it: brand boards, web and mobile comps. | [Leonxlnx/imagegen-skills](https://github.com/Leonxlnx/imagegen-skills) |
| **frontend-design** | Anthropic's guidance for UI that does not read as a template. | [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official) |
| **modern-web-guidance** | Current HTML, CSS and client-side JS best practices from the Chrome team. | [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance) |
| **logo-design** | From brief to production SVG logos, with test sheets, presentation boards and a 1,400+ logo reference library. | [kaankiziltug/logo-design-skill](https://github.com/kaankiziltug/logo-design-skill) |
| **unslop** · *plugin* | Turns vibecoded, AI-looking UI into an interface with its own character. | [heydamir/unslop](https://github.com/heydamir/unslop) |

### Video & Motion

| | What it does | From |
|---|---|---|
| **hyperframes** · **hyperframes-cli** · **hyperframes-registry** · **media-use** | HTML-to-video: launch films, explainers, captions, ~450 ready-made blocks, music, voiceover and sound effects. | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) |
| **brag** | `/brag` turns the project you are in into a short launch video. | [latent-spaces/brag](https://github.com/latent-spaces/brag) |

### CAD & Hardware

| | What it does | From |
|---|---|---|
| **text-to-cad** · *plugin* | 8 skills (`cad`, `engineering-drawing`, `fea`, `pcb`, `print3d`, `render`, `robot-simulation`, `sendcutsend`) and a local CAD MCP server: STEP/GLB/STL/3MF models, manufacturing checks, drawings, simulations. | [earthtojake/text-to-cad](https://github.com/earthtojake/text-to-cad) |
| **cad-drawings** | Inspect, compare, measure, edit and plot DWG/DXF drawings without AutoCAD. | [numikel/cad-drawings](https://github.com/numikel/cad-drawings) |

### Code understanding

| | What it does | From |
|---|---|---|
| **logictrail** · *plugin, my own* | Ask your codebase how it works. `/logictrail:explain` traces the real execution path behind a question, step by step, with the file and line behind every step. `/logictrail:update` re-runs saved flows after the code changed. | [werlen-nevio/LogicTrail](https://github.com/werlen-nevio/LogicTrail) |

### Process & browser

How the work is done, and checked where it runs. Superpowers is on in every session; Playwright and DevTools are what its verification and debugging steps use for web apps.

| | What it does | From |
|---|---|---|
| **superpowers** · *plugin* | A development process: brainstorm and agree on a design, write a plan, test first, debug systematically, verify before calling it done. 15 skills and a `SessionStart` hook that puts them first in every session. Brainstorm-preview telemetry off. | [obra/superpowers](https://github.com/obra/superpowers) |
| **playwright-cli** · *tool* | Drives a real browser from the shell: open a page, click through a flow, fill forms, screenshots, snapshots, end-to-end tests. Pinned to the reviewed version; its skill no longer pre-approves `run-code` and `npx playwright`, so those ask first. | [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli) |
| **chrome-devtools** · *MCP server* | Chrome DevTools for the agent: console, network, performance traces with insights, Lighthouse, memory snapshots. Pinned, registered directly with usage statistics, CrUX lookups and update checks off, in a throwaway Chrome profile. | [ChromeDevTools/chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp) |

### App Store shipping

| | What it does | From |
|---|---|---|
| **app-store-compliance** | Pre-submission audit against the App Store Review Guidelines and Google Play policy: 128 rejection patterns, the `/app-store-audit` command, and a guard hook that stops a store upload while a critical risk stands. | [mjmirza/app-store-compliance](https://github.com/mjmirza/app-store-compliance) |

### Security research

| | What it does | From |
|---|---|---|
| **SkillSpector** · **skill-inspector** · *guard* | Security scanner for agent skills (71 static patterns, YARA, AST and taint analysis, 0–100 risk score) and the skill that reviews a skill before it is installed: scan, read every flagged line, verdict APPROVE / CAUTION / REJECT. See [Guard](#guard-every-skill-is-checked-first). | [NVIDIA/SkillSpector](https://github.com/NVIDIA/SkillSpector) |
| **claude-bughunter** · *plugin* | 85 bug-bounty and red-team skills, 16 commands (`/recon`, `/hunt`, `/chain`, `/validate`, `/report`, `/autopilot` …) and an optional HackerOne MCP. **Only for targets you are authorized to test.** | [elementalsouls/Claude-BugHunter](https://github.com/elementalsouls/Claude-BugHunter) |

### Focus

| | What it does | From |
|---|---|---|
| **i-have-adhd** | `/i-have-adhd` shapes every answer: next action first, numbered steps, no tangents, visible wins. Stays on until "stop adhd mode". | [ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) |

### Claude's interface

Mods change Claude Code's own interface: a theme, rows above the prompt, slash commands. Themes are drawn in the Claude desktop app (local sessions); the rows above the prompt also in VS Code and the terminal.

| | What it does | From |
|---|---|---|
| **sternwarte** · *mod, my own* | Black & Amethyst theme for the desktop app, after Bearded Theme Black & Amethyst: flat like the VS Code theme, or an animated amethyst night sky behind it with `/sternwarte szene`. Git and pull-request states keep the app's own colors. The images in this README use its palette. | [mods/sternwarte](mods/sternwarte) |
| **hud** · *mod, my own* | An instrument row above the prompt: model and effort, context fill, the 5-hour and weekly limits with their reset, session cost and git branch. Flat bars turn amber at 60 % and red at 85 %. `/hud` hides it. | [mods/hud](mods/hud) |
| **halo** · *mod* | A mood line above the prompt whose color and motion show what Claude is doing: idle, writing, thinking, running a tool, a failed tool, waiting for you. | [ersinkoc/claude-mods](https://github.com/ersinkoc/claude-mods) |
| **questline** · *mod* | Task progress above the prompt: one segmented bar for the session's todos, the count and what is running now. | [ersinkoc/claude-mods](https://github.com/ersinkoc/claude-mods) |

### claude.ai account

These are not installed by the repo: they are tied to the claude.ai account and show up by themselves once you log in to Claude Code with it.

- **Connectors (10):** Gmail, Google Calendar, Google Drive, Notion, Atlassian Rovo, Asana, Context7, Expo, Goodnotes, Claude Docs
- **Account skills (15):** docx, pdf, pptx, xlsx, docs, skill-creator, deep-research, mascot-master-designer, google-workspace, import-memory, morning, artifact-emulator, built-in-browser, chrome-browser, computer-use

Every item with its full description is in the [catalog](docs/CATALOG.md).

## How it fits together

<p align="center">
  <img src="assets/overview.svg" alt="install.mjs installs settings, 9 plugins, 21 skills, 3 tools and an MCP server; those bring 5 subagents, 5 hooks, 21 slash commands and 3 MCP servers; the claude.ai login adds 10 connectors and 15 account skills" width="100%">
</p>

[`setup.json`](setup.json) is the single source of truth. [`install.mjs`](install.mjs) reads it and installs six kinds of things, in this order:

1. **Settings** — preference keys from [`config/settings.json`](config/settings.json), merged into `~/.claude/settings.json` after a backup.
2. **Guard** — the SkillSpector CLI (`uv tool install`), the `skill-inspector` skill and the `skillspector-gate` hook. It comes before plugins and skills so that each of them is scanned before it lands ([Guard](#guard-every-skill-is-checked-first)).
3. **Plugins** — `claude plugin marketplace add <repo>`, a SkillSpector scan of the plugin, then `claude plugin install <plugin>@<marketplace>`. My own mods come from [`mods/`](mods): they are copied to `~/.claude/local-mods` first and the marketplace is added from there, so they keep working if this clone moves. A copy there is only replaced by a newer version from the repo.
4. **Skills** — a SkillSpector scan of the skill folders, then `npx skills add <repo> -g -a claude-code -s <names>` with the [skills CLI](https://github.com/vercel-labs/skills), so they land in `~/.claude/skills`.
5. **Tools** — projects with their own installer, because they bring more than a skill: `npx impeccable install --providers=claude --scope=global` (skill, subagents, hooks; run with `IMPECCABLE_NO_TELEMETRY=1`) and the App Store guard's `install.sh` (skill, command, hook). The installer checks afterwards that each one really landed in `~/.claude`, and runs the App Store hook as `PYTHONSAFEPATH=1 bash …` ([why](#hooks)). Their installers are not scanned: read them. npm tools like `playwright-cli` are installed globally at the version pinned in `setup.json`, never `@latest`.
6. **MCP servers** — `claude mcp add --scope user <name> -- npx -y <package>@<version> <flags>`, pinned and with their telemetry flags (`chrome-devtools`). npx fetches the package when the server starts, so a version is read before it is pinned here; SkillSpector does not scan these.

## Guard: every skill is checked first

Skills and plugins run with the agent's trust, and most are never reviewed. So nothing new lands unchecked:

| Where | What happens |
|---|---|
| `install.mjs` | Scans each plugin and skill with [SkillSpector](https://github.com/NVIDIA/SkillSpector) before installing it. A clean `SAFE` scan installs; anything else shows the score and top findings and asks (`[y/N]`). With `--yes`, flagged items are skipped. |
| `skillspector-gate` hook | `PreToolUse` on `Bash\|PowerShell`: when Claude runs `npx skills add`, `claude plugin install`, or clones/copies something into `~/.claude/skills` (or `agents`, `commands`, `hooks`, `plugins`), the hook scans exactly what would be installed (for the skills CLI: the skill folders, not the whole repo) and asks for confirmation unless the scan is a complete `SAFE`. Every other command passes untouched. Results are cached for 30 minutes in `~/.claude/cache/skillspector-gate/`. |
| `skill-inspector` skill | The second, semantic line: reads the flagged lines in context and gives a verdict, `APPROVE`, `CAUTION` or `REJECT`. Ask Claude "is this skill safe?" or let the gate's prompt send you there. |

The static score alone says little: a bug-bounty skill full of payloads or a skill whose docs show `curl … | bash` scores high without doing anything wrong, and a low score can still hide intent. That is why a flagged scan asks instead of blocking, and why the skill-inspector review reads the source. The hook does not see `/plugin` in Claude Code's UI or files Claude writes directly; check those with the skill-inspector. A source it cannot read (a path built from a shell variable, a folder that is not there) is not guessed at: the hook asks.

Updates go through the same check: `--force` refreshes each plugin's marketplace, scans the new source, then updates. `claude plugin update` goes by the version number, so a plugin that ships new commits under an unchanged version is reinstalled instead (its data folder is kept).

## Hooks

<p align="center">
  <img src="assets/hooks.svg" alt="SessionStart: impeccable prepares the build session, and superpowers puts its process skills first. PreToolUse on Bash or PowerShell: the App Store guard. PostToolUse on Edit or Write: impeccable checks UI files. Stop: impeccable deep pass." width="100%">
</p>

| Event | Matcher | From | What it does |
|---|---|---|---|
| `SessionStart` | — | impeccable | Prepares the build session and loads the design context. |
| `PreToolUse` | `Bash\|PowerShell` | app-store-compliance | Stops an App Store Connect / Play Console upload while a critical rejection risk stands. |
| `PostToolUse` | `Edit\|Write` | impeccable | Checks UI files for design slop right after each edit. |
| `Stop` | — | impeccable | Design deep pass with the full rule set before the turn ends. |
| `SessionStart` | `startup\|clear\|compact` | superpowers | Puts the superpowers skills first: before any answer, check which process skill applies and use it. |
| `PreToolUse` | `Bash\|PowerShell` | skillspector-gate · *guard* | Scans a skill or plugin with SkillSpector before a command installs it, and asks unless the scan is clean. |

The tool hooks are written by the tools' own installers, with absolute paths for the machine they run on, so they are not copied from here. The one exception is my own [`hooks/skillspector-gate.mjs`](hooks/skillspector-gate.mjs), which the installer copies to `~/.claude/hooks/` and registers.

The App Store guard reads each command with `python3 -c`, and Python puts the current folder first on its import path: a `json.py` in the project Claude works in would run before every command. So the hook runs as `PYTHONSAFEPATH=1 bash ~/.claude/hooks/app-store-compliance-guard.sh` (`hardenHook` in `setup.json`). Its own `install.sh` only knows the plain command and adds it back on every run; `install.mjs` folds that back into the one prefixed entry, and `--check` flags a plain one.

## Settings

```jsonc
{
  "env": {                             // usage telemetry off, for everything Claude starts
    "IMPECCABLE_NO_TELEMETRY": "1",
    "HYPERFRAMES_NO_TELEMETRY": "1",
    "CAD_TELEMETRY": "0",
    "SUPERPOWERS_DISABLE_TELEMETRY": "1"
  },
  "model": "opus",
  "effortLevel": "xhigh",              // and per model: Opus/Fable xhigh, Sonnet medium
  "theme": "dark",
  "autoUpdatesChannel": "latest",
  "agentPushNotifEnabled": true
}
```

The `env` keys only reach processes Claude Code starts. text-to-cad's viewer and background engine go by its own settings, so on a new machine also run `cad telemetry off` and `cad update auto off` once (updates then wait for `cad update`, after a look at what changed).

## Optional: MCP servers

The plugins bring their own MCP servers (`cad` from text-to-cad, `hackerone` from claude-bughunter), and the installer registers `chrome-devtools` (see [How it fits together](#how-it-fits-together)). One more I use is set up by hand because it needs a local checkout: the **rigby2d** 2D animation editor. See [docs/MCP.md](docs/MCP.md).

## Keeping it current

```bash
node install.mjs --check        # what is installed, what is missing
node install.mjs --force        # update plugins and skills (each scanned first), update SkillSpector
                                # npm tools and MCP servers move only when their pin in setup.json does
node scripts/snapshot.mjs       # what this machine has that setup.json does not (and the reverse)
skillspector scan ~/.claude/skills/<name> --no-llm   # re-check an installed skill
```

When I add a skill or plugin, the gate scans it first; `snapshot.mjs` then tells me which repo it came from, and I add it to `setup.json` and commit.

My own mods I build in `~/.claude/local-mods`. When one is done I raise its version, copy its folder and `.claude-plugin/marketplace.json` into `mods/` and commit; `install.mjs --force` then brings the newer version to my other machines.

<details>
<summary><b>Retired upstream</b> — skills I still had locally that moved or merged</summary>

| Skill | Now | Why |
|---|---|---|
| hyperframes-animation, -core, -creative, -keyframes | `hyperframes` | Folded into the main HyperFrames guides. |
| hyperframes-audio | `media-use` | Folded into the media guide. |
| redesign-existing-projects | `design-taste-frontend` | The redesign route now lives in the main taste skill. |
| full-output-enforcement | — | Removed upstream. |

The installer does not install these; `--check` lists them as legacy if a machine still has them.

</details>

## Repo layout

```
claude-setup/
├── setup.json            # everything that gets installed, with sources
├── install.mjs           # the installer (Node 18+, no dependencies)
├── install.ps1           # Windows entry point (works with irm | iex)
├── install.sh            # macOS / Linux / Git Bash entry point (works with curl | bash)
├── config/settings.json  # preference keys merged into ~/.claude/settings.json
├── scripts/snapshot.mjs  # compare this machine with setup.json
├── hooks/                # skillspector-gate.mjs, my own PreToolUse hook
├── mods/                 # my own mods (sternwarte theme, hud), a local plugin marketplace
├── docs/                 # full catalog, MCP setup
└── assets/               # the images in this README
```

## Credits

Every skill and plugin here is the work of its authors, linked above, and keeps its own license (MIT, Apache-2.0, BSD-3-Clause, CC-BY-4.0 and OpenRoots ORA, see the [catalog](docs/CATALOG.md#licenses)). This repo holds only install metadata, scripts, docs and my own mods, under the [MIT license](LICENSE). The installers run code from those repos on your machine: read what you install.
