# MCP servers

## Already covered by the installer

| Server | Comes with | Notes |
|---|---|---|
| `chrome-devtools` | `install.mjs` (mcp section) | Registered for your user, pinned to `chrome-devtools-mcp@1.17.0` with usage statistics, CrUX lookups and update checks off and a temporary Chrome profile. See the [catalog](CATALOG.md#chrome-devtools). |
| `cad` | text-to-cad plugin | Runs locally through `uvx` (installs `cad-mcp` on first start). Needs [uv](https://docs.astral.sh/uv/). |
| `hackerone` | claude-bughunter plugin | Optional. Only reads your private HackerOne programs once you set an API username and token: `claude plugin configure claude-bughunter@elementalsouls`. Runs with `python3`. |

## rigby2d

[Rigby2D](https://github.com/jaisurya-dev-art/rigby2d) is an open-source 2D skeletal animation editor with a built-in MCP server: Claude can inspect, rig, animate and lip-sync `.rigby` projects, export sprite sheets and validate rigs.

It needs a local checkout and a folder it is allowed to touch, so it is set up by hand.

**1. Get the editor source** (Node.js 20+):

```bash
git clone https://github.com/jaisurya-dev-art/rigby2d.git ~/rigby2d
cd ~/rigby2d
npm install        # only needed for PSD import / AutoRig
node src/mcp/server.js --help
```

**2. Register it for your user** — `--root` is the folder with your animation projects; the server cannot read or write outside it:

```bash
# macOS / Linux
claude mcp add rigby2d -s user -- node ~/rigby2d/src/mcp/server.js --root ~/animations
```

```powershell
# Windows: full paths
claude mcp add rigby2d -s user -- node C:\Users\you\rigby2d\src\mcp\server.js --root C:\Users\you\animations
```

**3. Check:** `claude mcp list` should show `rigby2d` as connected. In Claude Code, `/mcp` lists its tools (`inspect_project`, `autorig`, `add_animation`, `lip_sync`, …).

Prefer Claude Desktop? Install [Rigby2D-AI.mcpb](https://github.com/jaisurya-dev-art/rigby2d/releases/latest/download/Rigby2D-AI.mcpb) instead. Full guide: [rigby2d.com/docs/mcp](https://rigby2d.com/docs/mcp.html).

## claude.ai connectors

Gmail, Google Calendar, Google Drive, Notion, Atlassian Rovo, Asana, Context7, Expo, Goodnotes and Claude Docs are connectors on the claude.ai account. Claude Code picks them up after `claude` → `/login` with the same account; manage them at claude.ai → Settings → Connectors.
