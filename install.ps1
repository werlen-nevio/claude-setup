# claude-setup — Windows entry point.
#
# From a clone:   .\install.ps1 [--check] [--dry-run] [--yes] [--only skills] ...
# Without clone:  irm https://raw.githubusercontent.com/werlen-nevio/claude-setup/main/install.ps1 | iex
#
# Checks for Node, git and Claude Code, clones the repo if needed, then hands over to install.mjs.

$ErrorActionPreference = 'Stop'
$RepoUrl = 'https://github.com/werlen-nevio/claude-setup.git'
$Forward = @($args)

function Write-Step($Text) { Write-Host "  $Text" -ForegroundColor DarkGray }
function Stop-Setup($Text) { Write-Host "  error: $Text" -ForegroundColor Red; exit 1 }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Stop-Setup 'Node.js 18+ is needed. Get it from https://nodejs.org (or: winget install OpenJS.NodeJS.LTS)'
}
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Stop-Setup 'git is needed. Get Git for Windows from https://git-scm.com (or: winget install Git.Git)'
}
if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
    Write-Host '  ! Claude Code is not on PATH yet. Install it first: https://claude.com/claude-code' -ForegroundColor Yellow
}

# Run from the folder this script lives in; when piped through iex there is none, so clone first.
$Here = $PSScriptRoot
if (-not $Here -or -not (Test-Path (Join-Path $Here 'install.mjs'))) {
    $Here = Join-Path $HOME 'claude-setup'
    if (Test-Path (Join-Path $Here '.git')) {
        Write-Step "updating $Here"
        git -C $Here pull --ff-only
    } else {
        Write-Step "cloning into $Here"
        git clone --depth 1 $RepoUrl $Here
    }
    if ($LASTEXITCODE -ne 0) { Stop-Setup 'could not fetch the repo' }
}

node (Join-Path $Here 'install.mjs') @Forward
exit $LASTEXITCODE
