#!/usr/bin/env node
// Writes hooks/palette.ts: the Sternwarte palette, worked out once by the
// makeColors helper that Claude Code's plugin-authoring skill ships. The mod
// ships the result only, not the helper.
//
//   node scripts/palette.mjs <path to make-colors.js>
//
// Run it again with a fresh make-colors.js when Claude Code updates, since a
// color added later shows the app's own until the palette is made again.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const helper = process.argv[2]
if (!helper) {
  console.error('usage: node scripts/palette.mjs <path to make-colors.js>')
  process.exit(2)
}
const { makeColors } = await import(pathToFileURL(path.resolve(helper)).href)

// Bearded Theme Black & Amethyst: cool near-blacks, amethyst accent. No git
// colors: those tokens are left out below, so open, merged, draft and closed
// keep the app's own colors.
const { theme, problems } = makeColors({
  label: 'Sternwarte Amethyst',
  id: 'sternwarte',
  only: 'dark',
  roles: { accent: '#a85ff1', danger: '#e35535', success: '#00a884', warning: '#c7910c', pro: '#d46ec0' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0c0f11',
        'surface-1': '#111418',
        'surface-2': '#161a1f',
        'surface-3': '#1a1e24',
        'text-primary': '#c8d0d9',
        'text-secondary': '#a0acbb',
        'text-muted': '#85929e',
      },
    },
  },
})

const blocking = problems.filter(line => line.startsWith("Desktop won't paint"))
if (blocking.length) {
  console.error(blocking.join('\n'))
  process.exit(1)
}

const tokens = Object.entries(theme.inputs.dark).filter(([token]) => !token.includes('git'))
const lines = tokens.map(([token, value]) => `      '${token}': '${value}',`)
const out = `// Made by scripts/palette.mjs from makeColors; do not edit by hand.
import type { ThemeColors } from 'claude-code'

export const PALETTE: ThemeColors = {
  v: ${theme.v},
  id: '${theme.id}',
  label: '${theme.label}',
  inputs: {
    dark: {
${lines.join('\n')}
    },
  },
}
`
const target = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'palette.ts')
fs.writeFileSync(target, out)
console.log(`${tokens.length} colors written to hooks/palette.ts (${problems.length} contrast notes, none blocking)`)
