// The HUD's drawing and formatting: pure functions of a snapshot, no `$`.
// Desktop gets one SVG row of instruments; the terminal a row of text.
import type { HudLimit, HudSnap } from '../types'

export const AMETHYST = '#a85ff1'

export function emptySnap(): HudSnap {
  return { limits: [], isRepo: false, changed: 0, ahead: 0, behind: 0, minute: 0 }
}

// ---------------------------------------------------------------- formats

export function modelName(id: string | undefined): string {
  if (!id) return 'Claude'
  const m = /(fable|mythos|opus|sonnet|haiku)-(\d+)(?:-(\d{1,2})(?!\d))?/i.exec(id)
  if (!m) return id.replace(/^claude-/, '').replace(/\[.*\]$/, '')
  const family = m[1]!
  return `${family.charAt(0).toUpperCase()}${family.slice(1).toLowerCase()} ${m[2]}${m[3] ? '.' + m[3] : ''}`
}

const EFFORT: Record<string, string> = { low: 'niedrig', medium: 'mittel', high: 'hoch', xhigh: 'sehr hoch', max: 'max' }

export function effortName(effort: string | undefined): string | undefined {
  return effort === undefined ? undefined : (EFFORT[effort] ?? effort)
}

export function fmtTokens(n: number | undefined): string {
  if (n === undefined || !Number.isFinite(n)) return '–'
  if (n >= 999_500) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`
  if (n >= 999.5) return `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k`
  return `${Math.round(n)}`
}

export function fmtSpan(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(s / 60)
  if (m < 1) return '<1m'
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h}h${String(m % 60).padStart(2, '0')}`
  return `${Math.floor(h / 24)}T ${h % 24}h`
}

export function fmtUsd(usd: number | undefined): string {
  if (usd === undefined || !Number.isFinite(usd)) return '–'
  return usd < 10 ? `$${usd.toFixed(2)}` : `$${usd.toFixed(1)}`
}

export function limitLabel(kind: string): string {
  if (kind === 'five_hour') return '5h-Limit'
  if (kind === 'seven_day') return 'Woche'
  if (kind === 'spend_limit') return 'Budget'
  return kind.replace(/_/g, ' ')
}

function untilReset(limit: HudLimit, now: number): string | undefined {
  if (!limit.resetsAt) return undefined
  const at = Date.parse(limit.resetsAt)
  return Number.isFinite(at) ? fmtSpan(at - now) : undefined
}

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)

/** Amethyst while there is room, amber from 60 %, red from 85 %. */
export function levelColors(ratio: number): readonly [string, string] {
  if (ratio >= 0.85) return ['#c9402a', '#f07a5c']
  if (ratio >= 0.6) return ['#a8760a', '#e0a63a']
  return ['#7d3fd6', '#c193f7']
}

// ---------------------------------------------------------------- git

/** `git status --porcelain=v2 --branch`: branch, ahead/behind and changed entries. */
export function parseGitStatus(out: string | undefined): Pick<HudSnap, 'isRepo' | 'branch' | 'changed' | 'ahead' | 'behind'> {
  if (out === undefined) return { isRepo: false, branch: undefined, changed: 0, ahead: 0, behind: 0 }
  let branch: string | undefined
  let ahead = 0
  let behind = 0
  let changed = 0
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('# branch.head ')) {
      const head = line.slice(14).trim()
      branch = head === '(detached)' ? 'detached' : head
    } else if (line.startsWith('# branch.ab ')) {
      const m = /\+(\d+) -(\d+)/.exec(line)
      if (m) {
        ahead = Number(m[1])
        behind = Number(m[2])
      }
    } else if (/^[12u?] /.test(line)) changed++
  }
  return { isRepo: true, branch, changed, ahead, behind }
}

// ---------------------------------------------------------------- meters

type Meter = { label: string; ratio: number; value: string; left: string; right?: string }

function meters(s: HudSnap, now: number): Meter[] {
  const list: Meter[] = [
    {
      label: 'Context',
      ratio: clamp01((s.ctxPercent ?? 0) / 100),
      value: s.ctxPercent === undefined ? '–' : `${Math.round(s.ctxPercent)} %`,
      left: s.ctxWindow ? `${fmtTokens(s.ctxTokens ?? 0)} / ${fmtTokens(s.ctxWindow)}` : 'noch keine Antwort',
    },
  ]
  for (const kind of ['five_hour', 'seven_day', 'spend_limit']) {
    const limit = s.limits.find(l => l.kind === kind)
    if (!limit) continue
    const reset = untilReset(limit, now)
    list.push({
      label: limitLabel(kind),
      ratio: clamp01(limit.percentUsed / 100),
      value: `${Math.round(limit.percentUsed)} %`,
      left: reset ? `Reset in ${reset}` : 'verbraucht',
      right: undefined,
    })
  }
  return list
}

function gitLine(s: HudSnap): string {
  if (!s.isRepo) return 'kein Repo'
  const parts = [s.changed === 0 ? 'sauber' : `${s.changed} geändert`]
  if (s.ahead) parts.push(`↑${s.ahead}`)
  if (s.behind) parts.push(`↓${s.behind}`)
  return parts.join(' · ')
}

export function summary(s: HudSnap, now: number): string {
  const ms = meters(s, now).map(m => `${m.label} ${m.value}`)
  const effort = effortName(s.effort)
  return [
    `${modelName(s.model)}${effort ? ` (Effort ${effort})` : ''}`,
    ...ms,
    `Kosten ${fmtUsd(s.costUsd)}`,
    s.isRepo ? `Branch ${s.branch ?? '–'}, ${gitLine(s)}` : 'kein Git-Repo',
  ].join('; ')
}

// ---------------------------------------------------------------- desktop SVG

const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif"
const H = 46

const CSS =
  '.lb{fill:#85929e;letter-spacing:.08em}.tp{fill:#e6e9ef}.tm{fill:#85929e}.tr{fill:#1f242b}.sep{stroke:#a85ff1;stroke-opacity:.22}' +
  '@media (prefers-color-scheme: light){.tp{fill:#1b1f24}.lb,.tm{fill:#5b6672}.tr{fill:#e3e6ea}}' +
  '.pulse{animation:pu 1.4s ease-in-out infinite}@keyframes pu{50%{opacity:.35}}' +
  '.sheen{animation:sh 2.4s linear infinite}@keyframes sh{from{transform:translateX(-50px)}to{transform:translateX(var(--w))}}'

function xml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function text(x: number, y: number, s: string, cls: string, size: number, opts: { weight?: number; anchor?: 'start' | 'end' } = {}): string {
  const { weight = 400, anchor = 'start' } = opts
  return `<text class="${cls}" x="${x.toFixed(1)}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" font-variant-numeric="tabular-nums">${xml(s)}</text>`
}

/** Cuts a label to about `maxW` pixels at `size`. */
function fit(s: string, size: number, maxW: number): string {
  const max = Math.max(3, Math.floor(maxW / (size * 0.56)))
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`
}

const MODEL_W = 128
const COST_W = 86
const GIT_W = 160
const GAP = 22
const PAD = 6
const METER_MIN = 104
const METER_MAX = 250

export function hudSvg(s: HudSnap, width: number, now: number, isWorking: boolean): { source: string; width: number; height: number; alt: string } {
  const W = Math.max(300, Math.round(width))
  const ms = meters(s, now)
  let showCost = true
  let showGit = true
  const meterWidth = (): number => {
    const blocks = 1 + ms.length + (showCost ? 1 : 0) + (showGit ? 1 : 0)
    const fixed = MODEL_W + (showCost ? COST_W : 0) + (showGit ? GIT_W : 0) + GAP * (blocks - 1) + PAD * 2
    return (W - fixed) / ms.length
  }
  if (meterWidth() < METER_MIN) showGit = false
  if (meterWidth() < METER_MIN) showCost = false
  const mw = Math.max(72, Math.min(METER_MAX, meterWidth()))

  const defs: string[] = []
  const body: string[] = []
  let x = PAD

  // Model and effort.
  body.push(`<path class="${isWorking ? 'pulse' : ''}" d="M${x + 6} 9l6 6-6 6-6-6z" fill="${AMETHYST}"/>`)
  body.push(text(x + 20, 20, fit(modelName(s.model), 13.5, MODEL_W - 22), 'tp', 13.5, { weight: 600 }))
  const effort = effortName(s.effort)
  body.push(text(x + 20, 39, effort ? `Effort ${effort}` : 'Effort –', 'tm', 10.5))
  x += MODEL_W

  const separator = (): void => {
    body.push(`<line class="sep" x1="${(x + GAP / 2).toFixed(1)}" y1="8" x2="${(x + GAP / 2).toFixed(1)}" y2="${H - 8}"/>`)
    x += GAP
  }

  ms.forEach((m, i) => {
    separator()
    const [c0, c1] = levelColors(m.ratio)
    const fillW = m.ratio > 0 ? Math.max(4, mw * m.ratio) : 0
    defs.push(`<linearGradient id="g${i}" x1="0" x2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`)
    body.push(text(x, 13, m.label.toUpperCase(), 'lb', 9.5, { weight: 600 }))
    body.push(text(x + mw, 14, m.value, 'tp', 12.5, { weight: 600, anchor: 'end' }))
    body.push(`<rect class="tr" x="${x.toFixed(1)}" y="20" width="${mw.toFixed(1)}" height="6" rx="3"/>`)
    if (fillW > 0) {
      body.push(`<rect x="${x.toFixed(1)}" y="20" width="${fillW.toFixed(1)}" height="6" rx="3" fill="url(#g${i})"/>`)
      // While Claude works, a faint light runs along the context bar.
      if (i === 0 && isWorking) {
        defs.push(`<clipPath id="c${i}"><rect x="${x.toFixed(1)}" y="20" width="${fillW.toFixed(1)}" height="6" rx="3"/></clipPath>`)
        body.push(`<g clip-path="url(#c${i})"><rect class="sheen" style="--w:${Math.round(fillW + 50)}px" x="${x.toFixed(1)}" y="20" width="40" height="6" fill="url(#shine)"/></g>`)
      }
    }
    body.push(text(x, 40, fit(m.left, 10.5, mw), 'tm', 10.5))
    x += mw
  })

  if (showCost) {
    separator()
    body.push(text(x, 13, 'KOSTEN', 'lb', 9.5, { weight: 600 }))
    body.push(text(x, 28.5, fmtUsd(s.costUsd), 'tp', 14, { weight: 600 }))
    const since = s.startedAt !== undefined && s.startedAt > 0 ? `seit ${fmtSpan(now - s.startedAt)}` : 'diese Session'
    body.push(text(x, 40, since, 'tm', 10.5))
    x += COST_W
  }

  if (showGit) {
    separator()
    body.push(text(x, 13, 'GIT', 'lb', 9.5, { weight: 600 }))
    // A drawn branch mark: the system font may lack a glyph for one.
    body.push(
      `<g fill="none" stroke="${AMETHYST}" stroke-width="1.4" stroke-linecap="round"><circle cx="${x + 3}" cy="18.5" r="1.8"/><circle cx="${x + 3}" cy="28" r="1.8"/><circle cx="${x + 10}" cy="20.5" r="1.8"/><path d="M${x + 3} 20.3V26.2M${x + 10} 22.3C${x + 10} 25 ${x + 3} 24 ${x + 3} 26.2"/></g>`,
    )
    body.push(text(x + 17, 28.5, fit(s.isRepo ? (s.branch ?? '–') : '–', 13.5, GIT_W - 17), 'tp', 13.5, { weight: 600 }))
    body.push(text(x, 40, gitLine(s), 'tm', 10.5))
    x += GIT_W
  }

  defs.push('<linearGradient id="shine" x1="0" x2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset=".5" stop-color="#ffffff" stop-opacity=".3"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>')

  const used = Math.min(W, Math.ceil(x + PAD))
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${used}" height="${H}" viewBox="0 0 ${used} ${H}"><style>${CSS}</style><defs>${defs.join('')}</defs>${body.join('')}</svg>`
  return { source, width: used, height: H, alt: summary(s, now) }
}

// ---------------------------------------------------------------- terminal

export type TermMeter = { label: string; filled: string; empty: string; color: string; value: string; note: string }

/** The terminal row's meters: eight-cell bars colored by level. */
export function termMeters(s: HudSnap, now: number): TermMeter[] {
  return meters(s, now).map(m => {
    const cells = 8
    const k = Math.round(m.ratio * cells)
    const note = m.label === 'Context' ? (s.ctxWindow ? `${fmtTokens(s.ctxTokens ?? 0)}/${fmtTokens(s.ctxWindow)}` : '') : m.left.replace('Reset in ', '↻')
    return { label: m.label === '5h-Limit' ? '5h' : m.label, filled: '█'.repeat(k), empty: '░'.repeat(cells - k), color: levelColors(m.ratio)[1], value: m.value.replace(' ', ''), note }
  })
}

export function termGit(s: HudSnap): string {
  if (!s.isRepo) return ''
  const bits = [`⎇ ${s.branch ?? '–'}`]
  if (s.changed) bits.push(`±${s.changed}`)
  if (s.ahead) bits.push(`↑${s.ahead}`)
  if (s.behind) bits.push(`↓${s.behind}`)
  return bits.join(' ')
}
