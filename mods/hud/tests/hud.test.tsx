import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { emptySnap, fmtSpan, fmtTokens, hudSvg, modelName, parseGitStatus } from '../hooks/gauge.ts'

const RUN = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 100 } }
const BAND = {
  plugin: 'hud',
  component: 'AbovePrompt' as const,
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 12, bodyColumns: 140, scroll: { offset: 0, bodyRows: 12 }, view: {} },
}
const ok = (stdout: string) => ({ value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
const GIT = '# branch.oid abc\n# branch.head feat/member-app\n# branch.upstream origin/feat/member-app\n# branch.ab +2 -0\n1 .M N... 100644 100644 100644 a b src/a.ts\n? notes.md\n'

function world(on: On, options: { repo?: boolean } = {}): { gitRuns: () => number } {
  let gitRuns = 0
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { tokens: 92_000, window: 200_000, percent: 46 },
      rateLimits: [
        { kind: 'five_hour', percentUsed: 67, resetsAt: '1970-01-01T03:12:00Z' },
        { kind: 'seven_day', percentUsed: 38 },
      ],
      cost: { usd: 1.24 },
    },
  }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.cwd', () => ({ value: '/work' }))
  on('process.run', ($, e) => {
    if (e.argv[0] !== 'git') return { value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    gitRuns++
    return options.repo === false ? { value: { exitCode: 128, stdout: '', stderr: 'not a git repository', isStdoutTruncated: false, isStderrTruncated: false } } : ok(GIT)
  })
  on('tool.call', () => ({ result: {} }))
  return { gitRuns: () => gitRuns }
}

describe('formats', () => {
  test('model names, tokens and spans read short', () => {
    expect(modelName('claude-opus-5-5')).toBe('Opus 5.5')
    expect(modelName('claude-sonnet-5-5[1m]')).toBe('Sonnet 5.5')
    expect(fmtTokens(92_000)).toBe('92k')
    expect(fmtTokens(1_000_000)).toBe('1.0M')
    expect(fmtSpan(72 * 60_000)).toBe('1h12')
    expect(fmtSpan(3 * 86_400_000 + 4 * 3_600_000)).toBe('3T 4h')
  })

  test('git status gives branch, ahead and the changed count', () => {
    expect(parseGitStatus(GIT)).toEqual({ isRepo: true, branch: 'feat/member-app', changed: 2, ahead: 2, behind: 0 })
    expect(parseGitStatus(undefined).isRepo).toBe(false)
  })

  test('a narrow band drops git, then cost, and keeps the meters', () => {
    const snap = { ...emptySnap(), ctxPercent: 46, ctxTokens: 92_000, ctxWindow: 200_000, limits: [{ kind: 'five_hour', percentUsed: 67 }], costUsd: 1.2, isRepo: true, branch: 'main' }
    expect(hudSvg(snap, 1100, 0, false).source.includes('GIT')).toBe(true)
    expect(hudSvg(snap, 480, 0, false).source.includes('GIT')).toBe(false)
    expect(hudSvg(snap, 480, 0, false).source.includes('CONTEXT')).toBe(true)
    expect(hudSvg(snap, 1100, 0, false).source.includes('&')).toBe(false)
  })
})

describe('hud band', () => {
  test('desktop draws the instruments as one SVG, with every figure in its alt', async ($, on) => {
    mock.clock(on, { now: 3_600_000 })
    mock.store(on)
    world(on)
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    const svg = await ui.find({ type: 'Svg' })
    expect(String(svg?.props.alt)).toBe('Opus 5.5; Context 46 %; 5h-Limit 67 %; Woche 38 %; Kosten $1.24; Branch feat/member-app, 2 geändert · ↑2')
    expect(String(svg?.props.source).includes('Reset in 2h12')).toBe(true)
    await ui.unmount()
  })

  test('the terminal draws a text row', async ($, on) => {
    mock.clock(on, { now: 3_600_000 })
    mock.store(on)
    world(on)
    await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    expect((await ui.find({ type: 'Text', text: /Opus 5\.5/ })) !== undefined).toBe(true)
    expect((await ui.find({ type: 'Text', text: /46%/ })) !== undefined).toBe(true)
    await ui.unmount()
  })

  test('/hud hides the band and brings it back, and the choice is kept', async ($, on) => {
    mock.clock(on, { now: 3_600_000 })
    mock.store(on)
    world(on)
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    expect((await $.command.run({ command: 'hud', args: '', ...RUN })).text).toBe('HUD ausgeblendet. /hud holt es zurück.')
    const hidden = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await hidden.find({ type: 'Svg' })).toBeUndefined()
    await hidden.unmount()
    expect((await $.command.run({ command: 'hud', args: '', ...RUN })).text).toBe('HUD eingeblendet.')
  })

  test('git runs again after an edit, not on every tick', async ($, on) => {
    const clock = mock.clock(on, { now: 3_600_000 })
    mock.store(on)
    const w = world(on)
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    // The first sample reads git once; the next tick does not.
    await clock.advance(2000)
    const first = w.gitRuns()
    expect(first).toBe(1)
    await clock.advance(2000)
    expect(w.gitRuns()).toBe(first)
    await $.tool.call({ tool: 'Edit', file_path: '/work/a.ts', old_string: 'a', new_string: 'b' })
    await clock.advance(2000)
    expect(w.gitRuns()).toBe(first + 1)
  })

  test('outside a repo the band says so and still shows the rest', async ($, on) => {
    mock.clock(on, { now: 3_600_000 })
    mock.store(on)
    world(on, { repo: false })
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(String((await ui.find({ type: 'Svg' }))?.props.alt).endsWith('kein Git-Repo')).toBe(true)
    await ui.unmount()
  })
})
