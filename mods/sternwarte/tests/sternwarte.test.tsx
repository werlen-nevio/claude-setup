import { describe, expect, mock, test } from 'claude-code/testing'
import type { On, ThemeSetArgs } from 'claude-code'

import { SCENE } from '../hooks/scene.ts'

const START = { surface: 'desktop' as const, isInteractive: true, cwd: '/w' }
const RUN = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 100 } }
const SKY = { scene: 'sternwarte', glass: { blur: 22, opacity: 0.66 } }
const BACKDROP = {
  plugin: 'sternwarte',
  component: 'Backdrop' as const,
  props: { scene: 'sternwarte', plugin: 'sternwarte', glass: { blur: 22, opacity: 0.66 } },
}

// The engine beneath the mod: it records every look set and every clear.
function engine(on: On, options: { refuseExtras?: boolean } = {}): { sets: ThemeSetArgs[]; clears: () => number } {
  const sets: ThemeSetArgs[] = []
  let clears = 0
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', (_, e) => {
    if (options.refuseExtras && (e.sound !== undefined || e.style !== undefined)) throw new Error('unknown attribute: sound')
    sets.push(e)
    return { value: { isDrawn: true as const, requestId: 'theme' } }
  })
  on('theme.clear', () => {
    clears++
    return { value: { isDrawn: false as const, reason: 'cleared' } }
  })
  return { sets, clears: () => clears }
}

describe('sternwarte', () => {
  test('a first session sets the flat look: palette, style and sound, no backdrop', async ($, on) => {
    mock.store(on)
    const world = engine(on)
    await $.session.start(START)

    expect(world.sets.length).toBe(1)
    const look = world.sets[0]!
    expect(look.backdrop).toBeUndefined()
    expect(look.colors?.label).toBe('Sternwarte Amethyst')
    expect(look.colors?.inputs.light).toBeUndefined()
    expect(look.colors?.inputs.dark?.['bg-user-message']).toBe('#1b1626')
    expect(look.style?.UserMessage).toBeDefined()
    expect(look.style?.AssistantMessage).toBeUndefined()
    expect(look.sound?.cues?.done).toBeDefined()
  })

  test('git colors are left to the app, so PR states keep their own colors', async ($, on) => {
    mock.store(on)
    const world = engine(on)
    await $.session.start(START)
    const tokens = Object.keys(world.sets[0]?.colors?.inputs.dark ?? {})
    expect(tokens.length > 50).toBe(true)
    expect(tokens.filter(token => token.includes('git'))).toEqual([])
  })

  test('/sternwarte szene sets the night sky with reply cards', async ($, on) => {
    mock.store(on)
    const world = engine(on)
    await $.session.start(START)
    const reply = await $.command.run({ command: 'sternwarte', args: 'szene', ...RUN })
    expect(reply.text).toBe('Sternwarte an: Amethyst-Sternenhimmel als Hintergrund.')
    const look = world.sets.at(-1)!
    expect(look.backdrop).toEqual(SKY)
    expect(look.style?.AssistantMessage).toBeDefined()

    // The choice is kept: the next session starts with the sky.
    await $.session.start(START)
    expect(world.sets.at(-1)?.backdrop).toEqual(SKY)
  })

  test('the backdrop draws the scene on desktop and mobile', async ($, on) => {
    mock.store(on)
    engine(on)
    await $.session.start(START)
    for (const surface of ['desktop', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...BACKDROP, surface })
      const svg = await ui.find({ type: 'Svg' })
      expect(svg?.props.source).toBe(SCENE)
      await ui.unmount()
    }
  })

  test('the scene stays under the length the desktop redraws', () => {
    expect(SCENE.length < 55_000).toBe(true)
    expect(SCENE.includes('<image')).toBe(false)
    expect(SCENE.includes('&')).toBe(false)
  })

  test('/sternwarte aus clears the look and the next session stays plain', async ($, on) => {
    mock.store(on)
    const world = engine(on)
    await $.session.start(START)
    const off = await $.command.run({ command: 'sternwarte', args: 'aus', ...RUN })
    expect(off.text).toBe('Sternwarte aus. Mit /sternwarte kommt sie zurück.')
    expect(world.clears()).toBe(1)

    await $.session.start(START)
    expect(world.sets.length).toBe(1)
  })

  test('the old still mode reads as flat, and a bare command toggles off and on', async ($, on) => {
    mock.store(on, { mode: 'still' })
    const world = engine(on)
    await $.session.start(START)
    expect(world.sets[0]?.backdrop).toBeUndefined()

    expect((await $.command.run({ command: 'sternwarte', args: '', ...RUN })).text).toBe('Sternwarte aus. Mit /sternwarte kommt sie zurück.')
    expect((await $.command.run({ command: 'sternwarte', args: '', ...RUN })).text).toBe('Sternwarte an: flacher Black-&-Amethyst-Look wie in VS Code.')
    expect(world.sets.at(-1)?.backdrop).toBeUndefined()
  })

  test('an unknown word is named, and nothing changes', async ($, on) => {
    mock.store(on)
    const world = engine(on)
    await $.session.start(START)
    const reply = await $.command.run({ command: 'sternwarte', args: 'disco', ...RUN })
    expect(reply.text).toBe('Unbekannt: "disco". Möglich: /sternwarte flach, /sternwarte szene, /sternwarte aus.')
    expect(world.sets.length).toBe(1)
    expect(world.clears()).toBe(0)
  })

  test('a build that refuses sound and style still gets the colors', async ($, on) => {
    mock.store(on)
    const world = engine(on, { refuseExtras: true })
    await $.session.start(START)
    expect(world.sets.length).toBe(1)
    expect(world.sets[0]?.sound).toBeUndefined()
    expect(world.sets[0]?.colors?.label).toBe('Sternwarte Amethyst')
  })
})
