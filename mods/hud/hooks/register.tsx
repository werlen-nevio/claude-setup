import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { HudSnap } from '../types'
import { AMETHYST, effortName, emptySnap, hudSvg, modelName, parseGitStatus, termGit, termMeters, fmtUsd } from './gauge.ts'

// HUD: model, context, limits, cost and git as one instrument row above the
// prompt, in black and amethyst. A light ticker reads `$.session.usage()`
// every 2 s and publishes only when a figure changed; git is read every 10 s
// and after a tool that may have touched the tree.

const snapAtom = atom({ plugin: 'hud', key: 'snap' } as const, null)
const hiddenAtom = atom({ plugin: 'hud', key: 'isHidden' } as const, false)

const GIT_STATUS = ['git', 'status', '--porcelain=v2', '--branch'] as const
const TOUCHES_TREE = new Set(['Bash', 'PowerShell', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const TICK_MS = 2000
const GIT_EVERY = 5

// Module state starts over on a reload; session.start fills it again.
let live: HudSnap = emptySnap()
let tick = 0
let isBusy = false
let isGitDue = true

async function sh($: EngineInterface, argv: readonly string[], timeoutMs: number, cwd?: string): Promise<string | undefined> {
  try {
    const r = await $.process.run(argv, cwd ? { timeoutMs, cwd } : { timeoutMs })
    return r.exitCode === 0 ? r.stdout : undefined
  } catch {
    return undefined
  }
}

async function sample($: EngineInterface): Promise<void> {
  if (isBusy) return
  isBusy = true
  try {
    tick++
    const next: HudSnap = { ...live, minute: Math.floor((await $.clock.now()) / 60_000) }
    try {
      const usage = await $.session.usage()
      next.ctxPercent = usage.context.percent
      next.ctxTokens = usage.context.tokens
      next.ctxWindow = usage.context.window
      next.limits = usage.rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt }))
      next.costUsd = usage.cost?.usd
      next.startedAt = usage.startedAt
    } catch {
      // A figure the engine cannot give now stays as it was.
    }
    try {
      next.model = await $.session.model()
    } catch {
      // Kept from the last request.
    }
    if (isGitDue || tick % GIT_EVERY === 0) {
      isGitDue = false
      let cwd: string | undefined
      try {
        cwd = await $.session.cwd()
      } catch {
        cwd = undefined
      }
      Object.assign(next, parseGitStatus(cwd === undefined ? undefined : await sh($, GIT_STATUS, 4000, cwd)))
    }
    if (JSON.stringify(next) !== JSON.stringify(live)) {
      live = next
      await update($, snapAtom, () => live)
    }
  } finally {
    isBusy = false
  }
}

async function setHidden($: EngineInterface, isHidden: boolean): Promise<void> {
  await update($, hiddenAtom, () => isHidden)
  try {
    await $.store.set('isHidden', isHidden)
  } catch {
    // Hidden for this session only.
  }
}

async function loadHidden($: EngineInterface): Promise<void> {
  try {
    const v = await $.store.get('isHidden')
    if (typeof v === 'boolean') await update($, hiddenAtom, () => v)
  } catch {
    // Nothing stored.
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'hud', description: 'Instrumentenleiste über dem Prompt (Context, Limits, Kosten, Git) ein- oder ausblenden' })
    await loadHidden($)
    live = emptySnap()
    tick = 0
    isGitDue = true
    $.clock.every(TICK_MS, () => void sample($).catch(() => undefined))
    void sample($).catch(() => undefined)
    return next(e)
  })

  on('command.run', { command: 'hud' }, async $ => {
    const isHidden = !(await read($, hiddenAtom))
    await setHidden($, isHidden)
    return { text: isHidden ? 'HUD ausgeblendet. /hud holt es zurück.' : 'HUD eingeblendet.' }
  })

  // The main loop's effort and model, as each request states them.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined && e.effort !== undefined) live = { ...live, effort: String(e.effort) }
    return yield* next(e)
  })

  // A tool that may have touched the tree makes git due at the next tick.
  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (TOUCHES_TREE.has(String(e.tool))) isGitDue = true
    return ran
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    isGitDue = true
    void sample($).catch(() => undefined)
    return done
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const drawn = await next(e)
    if (e.props.hasSurvey || (await read($, hiddenAtom))) return drawn
    const snap = await read($, snapAtom)
    if (!snap) return drawn
    const now = await $.clock.now()
    const cols = Math.max(20, (e.props.bodyColumns || 80) - 3)

    if (e.surface === 'terminal') {
      const { Box, Text } = $.ui.resolve(e)
      const [ctx, five, week] = termMeters(snap, now)
      const effort = effortName(snap.effort)
      const git = termGit(snap)
      return (
        <Box flexDirection="column">
          {drawn}
          <Box key="hud" flexDirection="row">
            <Text wrap="truncate-end">
              <Text color={AMETHYST} bold>◆ {modelName(snap.model)}</Text>
              <Text dimColor>{effort ? ` ${effort}` : ''}</Text>
              {ctx ? <Text>  <Text dimColor>{ctx.label} </Text><Text color={ctx.color}>{ctx.filled}</Text><Text dimColor>{ctx.empty}</Text> {ctx.value}<Text dimColor> {ctx.note}</Text></Text> : ''}
              {five ? <Text>  <Text dimColor>{five.label} </Text><Text color={five.color}>{five.filled}</Text><Text dimColor>{five.empty}</Text> {five.value}<Text dimColor> {five.note}</Text></Text> : ''}
              {week ? <Text>  <Text dimColor>{week.label} </Text><Text color={week.color}>{week.filled}</Text><Text dimColor>{week.empty}</Text> {week.value}</Text> : ''}
              <Text>  {fmtUsd(snap.costUsd)}</Text>
              <Text dimColor>{git ? `  ${git}` : ''}</Text>
            </Text>
          </Box>
        </Box>
      )
    }

    // Every surface but the terminal draws one SVG row of instruments. No
    // close button: the row stays; only /hud hides it.
    const { Box, Svg } = $.ui.resolve(e)
    const pic = hudSvg(snap, cols * 8 - 8, now, e.props.isWorking)
    return (
      <Box flexDirection="column">
        {drawn}
        <Box key="hud" flexDirection="row" alignItems="center">
          <Svg source={pic.source} alt={pic.alt} width={pic.width} height={pic.height} />
        </Box>
      </Box>
    )
  })
}
