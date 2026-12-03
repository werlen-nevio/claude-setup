#!/usr/bin/env bash
# claude-setup — macOS / Linux / Git Bash entry point.
#
# From a clone:   ./install.sh [--check] [--dry-run] [--yes] [--only skills] ...
# Without clone:  curl -fsSL https://raw.githubusercontent.com/werlen-nevio/claude-setup/main/install.sh | bash
#
# Checks for Node, git and Claude Code, clones the repo if needed, then hands over to install.mjs.
set -euo pipefail

REPO_URL="https://github.com/werlen-nevio/claude-setup.git"

die()  { printf '  \033[31merror:\033[0m %s\n' "$1" >&2; exit 1; }
step() { printf '  \033[2m%s\033[0m\n' "$1"; }

command -v node >/dev/null 2>&1 || die "Node.js 18+ is needed: https://nodejs.org (or: brew install node)"
command -v git  >/dev/null 2>&1 || die "git is needed: https://git-scm.com"
command -v claude >/dev/null 2>&1 || printf '  \033[33m!\033[0m Claude Code is not on PATH yet. Install it first: https://claude.com/claude-code\n'

# Run from the folder this script lives in; when piped through bash there is none, so clone first.
here=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi
if [ -z "$here" ] || [ ! -f "$here/install.mjs" ]; then
  here="$HOME/claude-setup"
  if [ -d "$here/.git" ]; then
    step "updating $here"
    git -C "$here" pull --ff-only
  else
    step "cloning into $here"
    git clone --depth 1 "$REPO_URL" "$here"
  fi
fi

# Under `curl | bash` stdin is the script itself; give the installer (and the
# installers it calls) the real terminal so their prompts work.
if [ ! -t 0 ] && (exec </dev/tty) 2>/dev/null; then
  exec node "$here/install.mjs" "$@" </dev/tty
fi
exec node "$here/install.mjs" "$@"
