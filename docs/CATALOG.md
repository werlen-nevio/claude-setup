# Catalog

Everything in [`setup.json`](../setup.json), grouped by what it is for, with the description each author ships. Generated from the installed skills; descriptions are shortened to their first sentences.

[Guard](#guard) · [Plugins](#plugins) · [Skills](#skills) · [Tools](#tools) · [Subagents](#subagents) · [claude.ai account](#claudeai-account) · [Licenses](#licenses)

## Guard

Installed first, so every plugin and skill below is scanned before it lands. See the [README](../README.md#guard-every-skill-is-checked-first).

### SkillSpector

NVIDIA's security scanner for agent skills: 71 static patterns (prompt injection, exfiltration, supply chain, MCP tool poisoning …), YARA, AST and taint analysis, and a 0–100 risk score.

Source: [NVIDIA/SkillSpector](https://github.com/NVIDIA/SkillSpector) · install: `uv tool install --python 3.13 git+https://github.com/NVIDIA/SkillSpector.git`

| Skill | What it does |
|---|---|
| `skill-inspector` | Review AI agent skills before installation using NVIDIA SkillSpector and source-aware semantic review. Use when asked whether a skill or downloaded skill folder is safe, trustworthy, installable, over-permissioned, or malicious. |

- **Hooks:** PreToolUse (Bash|PowerShell): `skillspector-gate` scans a skill or plugin before a command installs it and asks unless the scan is clean. Source: [`hooks/skillspector-gate.mjs`](../hooks/skillspector-gate.mjs), my own.

## Plugins

### logictrail — my own

Ask your codebase how it works. /logictrail:explain traces the real execution path behind a question, step by step, with the file and line behind every step. /logictrail:update re-runs saved flows after the code changed.

Source: [werlen-nevio/LogicTrail](https://github.com/werlen-nevio/LogicTrail) · category: Code understanding · install: `claude plugin install logictrail@logictrail`

| Skill | What it does |
|---|---|
| `explain` | Explain how a feature of this codebase works by tracing the execution path the code actually takes (components, API routes, services, database calls, events, external APIs and the branches between them) with LogicTrail, citing the file and line behind every step. |
| `update` | Update saved LogicTrail flows (in .logictrail/) after the code changed, re-running them with the question or starting point they were made with, and explain what changed in the code path. |

### unslop

Turns vibecoded, AI-looking UI into a designed interface with its own character.

Source: [heydamir/unslop](https://github.com/heydamir/unslop) · category: Design & UI · install: `claude plugin install unslop@heydamir`

| Skill | What it does |
|---|---|
| `unslop` | Turns vibecoded, AI-looking UI into a designed interface with its own character. |

### text-to-cad

Generates 3D models as STEP, GLB, STL or 3MF, runs design-for-manufacturing checks, makes engineering drawings, FEA, PCBs and robot simulations. Ships 8 skills and a local CAD MCP server.

Source: [earthtojake/text-to-cad](https://github.com/earthtojake/text-to-cad) · category: CAD & Hardware · install: `claude plugin install text-to-cad@earthtojake`

| Skill | What it does |
|---|---|
| `cad` | Creates and edits parametric CAD parts, assemblies and 2D profiles as Python build123d models that text-to-cad's server builds and the CAD Viewer shows live; exports STEP, STL, 3MF, GLB, DXF and xbf files on request; resolves prompt references, measures geometry, checks whether a part can be machined, cut and bent, molded or printed, and articulates or animates assemblies. |
| `engineering-drawing` | Make an engineering drawing of a part as a PDF - orthographic views with hidden lines and centre marks, real dimensions, hole callouts, notes and a title block on ISO sheets, all projected from the part's geometry so the drawing follows the model. |
| `fea` | Checks whether a part or an assembly of bonded parts holds under its loads, as a linear static stress study of a STEP, an xbf or a text-to-cad model, meshed by netgen and solved by CalculiX, giving peak von Mises stress, safety factor against yield and deflection drawn on the part. |
| `pcb` | Create, edit, lay out and review native KiCad circuit boards (.kicad_pcb) and their schematics (.kicad_sch) - parts and nets, ERC, placement and routing, DRC, and a review before ordering (fab limits, decoupling, track width for current, assembly and BOM sourcing for JLCPCB, PCBWay or another fab); exports fabrication files, the netlist and BOM, or STEP for enclosure design. |
| `print3d` | Prints a part - slices an `.stl`, `.3mf` or `.obj` into printer-ready G-code with OrcaSlicer, headless or in the app, with built-in profiles for most FDM printers (Prusa, Bambu Lab, Creality, Voron), and sends it to a Bambu Lab printer through Bambu Connect or Bambu Studio. |
| `render` | Renders photoreal images and videos of a text-to-cad model, a STEP or an xbf with Blender, for people to look at, such as a hero shot, a README picture, a product post, a turntable or a film of a model's motion or animation. |
| `robot-simulation` | Robot and world descriptions (URDF, SRDF, MJCF) for ROS, MoveIt and MuJoCo. |
| `sendcutsend` | Review DXF and STEP/STP uploads for SendCutSend.com orders using its ordering guide, catalog, and specs. |

### claude-bughunter

85 bug-bounty and red-team skills, 16 slash commands (/recon, /hunt, /validate, /report …) and an optional HackerOne MCP. For authorized testing only.

Source: [elementalsouls/Claude-BugHunter](https://github.com/elementalsouls/Claude-BugHunter) · category: Security research · install: `claude plugin install claude-bughunter@elementalsouls`

<details><summary>85 skills</summary>

`apk-redteam-pipeline` · `bb-local-toolkit` · `bb-methodology` · `bug-bounty` · `bugcrowd-reporting` · `cloud-iam-deep` · `enterprise-vpn-attack` · `evidence-hygiene` · `exploit-completion` · `hunt-api-misconfig` · `hunt-aspnet` · `hunt-ato` · `hunt-auth-bypass` · `hunt-brute-force` · `hunt-business-logic` · `hunt-cache-poison` · `hunt-captcha-bypass` · `hunt-cicd` · `hunt-clickjacking` · `hunt-cloud-misconfig` · `hunt-cors` · `hunt-csrf` · `hunt-deserialization` · `hunt-dispatch` · `hunt-dom` · `hunt-exceptional-conditions` · `hunt-file-upload` · `hunt-fintech-graphql` · `hunt-forgot-password` · `hunt-graphql` · `hunt-grpc` · `hunt-host-header` · `hunt-html-injection` · `hunt-http-smuggling` · `hunt-idor` · `hunt-jwt-crypto` · `hunt-k8s` · `hunt-laravel` · `hunt-ldap` · `hunt-lfi` · `hunt-llm-ai` · `hunt-mfa-bypass` · `hunt-misc` · `hunt-nextjs` · `hunt-nodejs` · `hunt-nosqli` · `hunt-ntlm-info` · `hunt-oauth` · `hunt-open-redirect` · `hunt-race-condition` · `hunt-rag-vector` · `hunt-rce` · `hunt-saml` · `hunt-session` · `hunt-shadow-api` · `hunt-sharepoint` · `hunt-source-leak` · `hunt-spa-api` · `hunt-springboot` · `hunt-sqli` · `hunt-ssrf` · `hunt-ssti` · `hunt-subdomain` · `hunt-tls-network` · `hunt-websocket` · `hunt-xss` · `hunt-xxe` · `ios-redteam-pipeline` · `m365-entra-attack` · `meme-coin-audit` · `mid-engagement-ir-detection` · `offensive-osint` · `okta-attack` · `osint-methodology` · `recon-scope-triage` · `redteam-mindset` · `redteam-report-template` · `regression-hunting` · `report-writing` · `security-arsenal` · `supply-chain-attack-recon` · `triage-validation` · `vmware-vcenter-attack` · `web2-recon` · `web3-audit`

</details>

Commands: `/autopilot` `/chain` `/diff` `/hunt` `/intel` `/memory-gc` `/pickup` `/recon` `/remember` `/report` `/scope` `/surface` `/token-scan` `/triage` `/validate` `/web3-audit`

### halo

KOZMOS mod: a one-row mood line above the prompt whose color and motion show what Claude is doing: calm blue breathing when idle, a violet flow while it writes, a magenta shimmer while it thinks, the running tool's color racing across, a red flash when a tool fails, an amber blink when it waits for you.

Source: [ersinkoc/claude-mods](https://github.com/ersinkoc/claude-mods) · category: Claude's interface · install: `claude plugin install halo@kozmos`

Commands: `/halo` (show or hide the line)

### questline

KOZMOS mod: task progress above the prompt. One segmented bar for the session's todos and tasks (done green, running violet, waiting gray), the count, what is running now and for how long. Hides itself two minutes after everything is done.

Source: [ersinkoc/claude-mods](https://github.com/ersinkoc/claude-mods) · category: Claude's interface · install: `claude plugin install questline@kozmos`

Commands: `/questline` (show or hide the bar)

### sternwarte — my own

Black & Amethyst theme for the Claude desktop app, after [Bearded Theme Black & Amethyst](https://github.com/BeardedBear/bearded-theme): cool near-black surfaces, amethyst `#a85ff1` accent, code colors from that theme. By default flat, like the theme in VS Code; `/sternwarte szene` puts an animated amethyst night sky behind it (nebulae, stars, a ringed planet, a small observatory) with the replies on dark cards. Git and pull-request states (open, merged, draft, closed) keep the app's own colors. A quiet sound set plays once the speaker in the title bar is on. Dark only; terminal and VS Code draw no themes.

Source: [mods/sternwarte](../mods/sternwarte) in this repo · category: Claude's interface · install: copied to `~/.claude/local-mods`, then `claude plugin install sternwarte@local-mods`

Commands: `/sternwarte [flach|szene|aus]`

### hud — my own

An instrument row above the prompt, in black and amethyst: model and effort, context fill with tokens, the 5-hour and weekly limits with the time to their reset, the session's cost and the git branch with changed files and ahead/behind. Flat bars turn amber at 60 % and red at 85 %. It reads the session's own figures every 2 seconds and runs `git status` every 10 seconds and after file edits; nothing else, no network. Desktop app and VS Code draw one SVG row, the terminal a text row.

Source: [mods/hud](../mods/hud) in this repo · category: Claude's interface · install: copied to `~/.claude/local-mods`, then `claude plugin install hud@local-mods`

Commands: `/hud` (hide or show the row)

## Skills

Installed with the [skills CLI](https://github.com/vercel-labs/skills): `npx skills add <repo> -g -a claude-code -s <names>`.

### Design & UI

| Skill | What it does | Source |
|---|---|---|
| `design-taste-frontend` | tasteskill 2.5.1, the anti-slop frontend skill. | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| `design-taste-frontend-v1` | The original v1 taste-skill, preserved for projects depending on its exact behavior. The current default is `design-taste-frontend` (v2 experimental), which is a substantial rewrite. Use this v1 install name only if you need exact backward compatibility. | [Leonxlnx/taste-skill-classics](https://github.com/Leonxlnx/taste-skill-classics) |
| `gpt-taste` | Elite UX/UI & Advanced GSAP Motion Engineer. | [Leonxlnx/taste-skill-classics](https://github.com/Leonxlnx/taste-skill-classics) |
| `high-end-visual-design` | Teaches the AI to design like a high-end agency. Defines the exact fonts, spacing, shadows, card structures, and animations that make a website feel expensive. Blocks all the common defaults that make AI designs look cheap or generic. | [Leonxlnx/taste-skill-classics](https://github.com/Leonxlnx/taste-skill-classics) |
| `industrial-brutalist-ui` | Raw mechanical interfaces fusing Swiss typographic print with military terminal aesthetics. Rigid grids, extreme type scale contrast, utilitarian color, analog degradation effects. | [Leonxlnx/taste-skill-classics](https://github.com/Leonxlnx/taste-skill-classics) |
| `minimalist-ui` | Clean editorial-style interfaces. Warm monochrome palette, typographic contrast, flat bento grids, muted pastels. No gradients, no heavy shadows. | [Leonxlnx/taste-skill-classics](https://github.com/Leonxlnx/taste-skill-classics) |
| `stitch-design-taste` | Semantic Design System Skill for Google Stitch. Generates agent-friendly DESIGN.md files that enforce premium, anti-generic UI standards — strict typography, calibrated color, asymmetric layouts, perpetual micro-motion, and hardware-accelerated performance. | [Leonxlnx/taste-skill-classics](https://github.com/Leonxlnx/taste-skill-classics) |
| `brandkit` | Premium brand-kit image generation skill for creating high-end brand-guidelines boards, logo systems, identity decks, and visual-world presentations. | [Leonxlnx/imagegen-skills](https://github.com/Leonxlnx/imagegen-skills) |
| `image-to-code` | Elite website image-to-code skill for Codex. For visually important web tasks, it must first generate the design image(s) itself, deeply analyze them, then implement the website to match them as closely as possible. | [Leonxlnx/imagegen-skills](https://github.com/Leonxlnx/imagegen-skills) |
| `imagegen-frontend-mobile` | Elite mobile app image-generation skill for creating premium, app-native screen concepts and flows. Designed for iOS, Android, and cross-platform mobile products. | [Leonxlnx/imagegen-skills](https://github.com/Leonxlnx/imagegen-skills) |
| `imagegen-frontend-web` | Elite frontend image-direction skill for generating premium, conversion-aware website design references. CRITICAL OUTPUT RULE — generate ONE separate horizontal image FOR EVERY section. A landing page with 8 sections produces 8 images. | [Leonxlnx/imagegen-skills](https://github.com/Leonxlnx/imagegen-skills) |
| `frontend-design` | Guidance for distinctive, intentional visual design when building new UI or reshaping an existing one. Helps with aesthetic direction, typography, and making choices that don't read as templated defaults. | [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official) |
| `modern-web-guidance` | Search tool for modern web development best practices. MANDATORY: Execute FIRST for all HTML/CSS and clientside JS tasks. Do NOT skip — web APIs evolve rapidly and training weights contain obsolete patterns. | [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance) |
| `logo-design` | Professional logo and brand-mark design, from brief to production files. | [kaankiziltug/logo-design-skill](https://github.com/kaankiziltug/logo-design-skill) |

### Video & Motion

| Skill | What it does | Source |
|---|---|---|
| `hyperframes` | Read first to make, edit, animate or render any video with HyperFrames (HTML rendered to video), including launch films, explainers, music videos, charts, maps, vertical clips, title cards, captions and overlays. | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) |
| `hyperframes-cli` | HyperFrames CLI - scaffold, check frames, edit timelines, preview, render, share and project history; read JSON and recover from failures. | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) |
| `hyperframes-registry` | About 450 ready-made HyperFrames blocks and components installed as editable source - transitions, overlays, titles, kinetic type, captions, charts, map overlays, 3D, camera moves. | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) |
| `media-use` | Get or make any media for a HyperFrames video - music, sound effects, images, icons, logos, voiceover, avatar and generated video, transcripts, cutouts, colour grades and looks - with HeyGen or free local tools, and mix placed audio. | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) |
| `brag` | Turn the current project website into a short, polished, shareable launch video using Hyperframes. Use when someone says "/brag", "let's brag about this", "make a launch video", "turn this into a video", or wants to share what they built. | [latent-spaces/brag](https://github.com/latent-spaces/brag) |

### CAD & Hardware

| Skill | What it does | Source |
|---|---|---|
| `cad-drawings` | Use this skill when the user wants to inspect, compare, render, measure, edit, or plot CAD drawings in DWG or DXF format, even if they only mention "show me this plan", "what changed between these revisions", "update the title blocks", "export the sheets to PDF", "I need PDFs", or "how big is this area". | [numikel/cad-drawings](https://github.com/numikel/cad-drawings) |

### Focus

| Skill | What it does | Source |
|---|---|---|
| `i-have-adhd` | Shape output for a reader with ADHD: lead with the next action, number multi-step work, restate state across turns, suppress tangents, give specific time estimates, make wins visible. Invoke with /i-have-adhd; stays on until "stop adhd mode". | [ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) |

## Tools

Projects with their own installer, because they bring more than a skill.

### impeccable

Design vocabulary for the agent: /impeccable shape, critique, audit, polish, animate, bolder … Installs the skill, 5 review subagents and a design-detector hook that checks UI edits as they happen.

- **Agents:** `impeccable-asset-producer`, `impeccable-documenter`, `impeccable-finish-reviewer`, `impeccable-manual-edit-applier`, `impeccable-motion-reviewer`
- **Hooks:** SessionStart: prepare build session, PostToolUse (Edit|Write): check UI changes, Stop: design deep pass

Source: [pbakaus/impeccable](https://github.com/pbakaus/impeccable) · install: `IMPECCABLE_NO_TELEMETRY=1 npx impeccable install -y --providers=claude --scope=global` (telemetry and the update check are on by default; the variable turns both off)

### app-store-compliance

Pre-submission audit against the App Store Review Guidelines and Google Play policy: 128 rejection patterns, a /app-store-audit command and a guard hook that stops a store upload while a critical risk stands.

- **Commands:** `/app-store-audit`
- **Hooks:** PreToolUse (Bash|PowerShell): block store submits with critical rejection risks. Registered as `PYTHONSAFEPATH=1 bash ~/.claude/hooks/app-store-compliance-guard.sh`, so its `python3 -c` calls never import a module from the project folder.

Source: [mjmirza/app-store-compliance](https://github.com/mjmirza/app-store-compliance) · install: `git clone https://github.com/mjmirza/app-store-compliance ~/repositories/app-store-compliance && bash ~/repositories/app-store-compliance/scripts/install.sh`, then put `PYTHONSAFEPATH=1 ` in front of the hook command it adds (`install.mjs` does that itself)

## Subagents

| Agent | What it does | From |
|---|---|---|
| `impeccable-asset-producer` | Produces clean reusable raster assets from approved Impeccable mock references without redesigning the direction. | impeccable |
| `impeccable-documenter` | Records DESIGN.md and its sidecar from a finished Impeccable build, deriving the design system from the shipped artifact rather than from intentions. | impeccable |
| `impeccable-finish-reviewer` | Reviews a finished Impeccable build against its direction contract, the approved comp, and the chosen world's quality bar, returning an ordered list of material fixes. | impeccable |
| `impeccable-manual-edit-applier` | Applies leased Impeccable live manual copy-edit batches to source and returns canonical Apply results. | impeccable |
| `impeccable-motion-reviewer` | Reviews captured Impeccable motion for continuity, timing, craft, and reduced-motion behavior, returning evidence-cited material fixes. | impeccable |

## claude.ai account

Tied to the claude.ai account, not to this repo: they appear once you log in to Claude Code with that account.

**Connectors:** Gmail · Google Calendar · Google Drive · Notion · Atlassian Rovo · Asana · Context7 · Expo · Goodnotes · Claude Docs

**Account skills:** `docx` · `pdf` · `pptx` · `xlsx` · `docs` · `skill-creator` · `deep-research` · `mascot-master-designer` · `google-workspace` · `import-memory` · `morning` · `artifact-emulator` · `built-in-browser` · `chrome-browser` · `computer-use`

## Licenses

Each project keeps its own license. This repo only links to them, except my own mods in `mods/`, which are part of it.

| Project | License |
|---|---|
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | MIT |
| [Leonxlnx/taste-skill-classics](https://github.com/Leonxlnx/taste-skill-classics) | MIT |
| [Leonxlnx/imagegen-skills](https://github.com/Leonxlnx/imagegen-skills) | MIT |
| [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official) | Apache-2.0 |
| [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance) | Apache-2.0 |
| [kaankiziltug/logo-design-skill](https://github.com/kaankiziltug/logo-design-skill) | MIT |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | Apache-2.0 |
| [latent-spaces/brag](https://github.com/latent-spaces/brag) | MIT |
| [numikel/cad-drawings](https://github.com/numikel/cad-drawings) | MIT |
| [ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) | MIT |
| [werlen-nevio/LogicTrail](https://github.com/werlen-nevio/LogicTrail) | MIT |
| [heydamir/unslop](https://github.com/heydamir/unslop) | CC-BY-4.0 |
| [earthtojake/text-to-cad](https://github.com/earthtojake/text-to-cad) | MIT |
| [elementalsouls/Claude-BugHunter](https://github.com/elementalsouls/Claude-BugHunter) | MIT |
| [ersinkoc/claude-mods](https://github.com/ersinkoc/claude-mods) (KOZMOS) | MIT |
| [mods/](../mods) in this repo (sternwarte, hud) | MIT, as this repo |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | Apache-2.0 |
| [NVIDIA/SkillSpector](https://github.com/NVIDIA/SkillSpector) | Apache-2.0 |
| [mjmirza/app-store-compliance](https://github.com/mjmirza/app-store-compliance) | OpenRoots ORA 2.3 |
| [jaisurya-dev-art/rigby2d](https://github.com/jaisurya-dev-art/rigby2d) | Apache-2.0 |
