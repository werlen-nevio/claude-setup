import type { EngineInterface, Register, ThemeColors, ThemeSetArgs, ThemeSound, ThemeStyle } from 'claude-code'

import { PALETTE } from './palette.ts'
import { SCENE, SCENE_NAME } from './scene.ts'

// Sternwarte: black and amethyst, inspired by the Bearded Theme Black &
// Amethyst palette. By default a flat look like that theme in VS Code; on
// request an amethyst night sky behind it. Dark only, as that idea is.

// ---------------------------------------------------------------- colors

// Cool near-blacks for the surfaces, amethyst for keywords and focus, green
// strings, red names, amber variables, magenta literals (scripts/palette.mjs
// makes it). No git colors: the app keeps its own, so open, merged, draft and
// closed read as on GitHub. Then the four message colors the palette lacks.
const COLORS: ThemeColors = {
  ...PALETTE,
  inputs: {
    dark: {
      ...PALETTE.inputs.dark,
      'bg-user-message': '#1b1626',
      'text-user-message': '#e6dcff',
      'bg-assistant-message': '#111418',
      'text-assistant-message': '#c8d0d9',
    },
  },
}

// ---------------------------------------------------------------- style

// Flat, as in the editor: the person's messages in a quiet amethyst-edged
// box, replies as plain text on the page, tool rows in the code font.
const FLAT_STYLE: ThemeStyle = {
  Heading: { fontWeight: 'semibold', color: 'text-accent' },
  UserMessage: {
    backgroundColor: 'bg-user-message',
    color: 'text-user-message',
    radius: 10,
    borderColor: '#a85ff14d',
    borderWidth: 1,
    paddingX: 14,
    paddingY: 10,
  },
  ToolUse: { backgroundColor: 'surface-1', color: 'text-secondary', fontFamily: ['code'], radius: 6, paddingX: 8 },
}

// Over the night sky the replies get solid cards, so the words stay sharp
// above the stars.
const SCENE_STYLE: ThemeStyle = {
  ...FLAT_STYLE,
  AssistantMessage: {
    backgroundColor: 'bg-assistant-message',
    color: 'text-assistant-message',
    radius: 12,
    paddingX: 16,
    paddingY: 12,
    borderColor: 'border',
    borderWidth: 1,
  },
}

// ---------------------------------------------------------------- sound

// Quiet enough to sit beside hours of work: a low hum, a soft pad and a
// rare far-off bell. Cues stay short. Plays only once the speaker is on.
const SOUND: ThemeSound = {
  ambience: {
    layers: [
      { wave: 'brown', drone: true, gain: 0.07, filter: { type: 'lowpass', hz: 260, to: 420 } },
      { wave: 'sine', notes: ['A2', 'E3'], drone: true, gain: 0.08, filter: { type: 'lowpass', hz: 700 }, tremolo: { hz: 0.07, depth: 0.45 } },
      { wave: 'bell', notes: ['E5', 'G5', 'A5', 'B5', 'D6'], scatter: 0.05, gain: 0.06, attack: 0.01, release: 2.5 },
    ],
    reverb: 0.5,
  },
  cues: {
    send: { layers: [{ wave: 'sine', notes: ['A4', 'E5'], step: 0.07, gain: 0.22, release: 0.25 }] },
    tool: { layers: [{ wave: 'bell', notes: ['B6'], gain: 0.05, attack: 0.002, release: 0.08, filter: { type: 'lowpass', hz: 4000 } }] },
    done: { layers: [{ wave: 'bell', notes: ['E5', 'G#5', 'B5', 'E6'], step: 0.09, gain: 0.2, release: 1.2 }], reverb: 0.4 },
    ask: { layers: [{ wave: 'triangle', notes: ['B5', 'E5'], step: 0.14, gain: 0.18, release: 0.35 }] },
    error: {
      layers: [
        { wave: 'sine', notes: ['E3'], glide: -5, gain: 0.28, attack: 0.01, release: 0.6 },
        { wave: 'brown', gain: 0.08, attack: 0.01, release: 0.3 },
      ],
    },
    compact: { layers: [{ wave: 'pink', gain: 0.1, attack: 0.4, release: 0.8, filter: { type: 'bandpass', hz: 400, to: 3000 } }] },
    click: { layers: [{ wave: 'bell', notes: ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'], gain: 0.16, release: 1 }], reverb: 0.4 },
  },
}

// ---------------------------------------------------------------- modes

type Mode = 'flach' | 'szene' | 'aus'
type OnMode = Exclude<Mode, 'aus'>

const MODE_KEY = 'mode'

function lookFor(mode: OnMode, isFull: boolean): ThemeSetArgs {
  if (mode === 'szene') {
    const backdrop = { scene: SCENE_NAME, glass: { blur: 22, opacity: 0.66 } }
    return isFull ? { colors: COLORS, backdrop, sound: SOUND, style: SCENE_STYLE } : { colors: COLORS, backdrop }
  }
  // Flat: no backdrop, the palette paints the page as a color theme does.
  return isFull ? { colors: COLORS, sound: SOUND, style: FLAT_STYLE } : { colors: COLORS }
}

function modeFrom(text: string): Mode | undefined {
  const word = text.trim().toLowerCase()
  if (word === 'flach' || word === 'an' || word === 'on' || word === 'still' || word === 'vscode') return 'flach'
  if (word === 'szene' || word === 'himmel' || word === 'sterne') return 'szene'
  if (word === 'aus' || word === 'off') return 'aus'
  return undefined
}

async function storedMode($: EngineInterface): Promise<Mode> {
  try {
    const value = await $.store.get(MODE_KEY)
    if (value === 'szene' || value === 'aus') return value
  } catch {
    // Nothing stored yet.
  }
  // Nothing stored, or the old still mode: the flat look.
  return 'flach'
}

async function keepMode($: EngineInterface, mode: Mode): Promise<void> {
  try {
    await $.store.set(MODE_KEY, mode)
  } catch {
    // Kept for this session only.
  }
}

// Sets the look; a build that refuses sound or style gets the colors.
async function apply($: EngineInterface, mode: OnMode): Promise<string | undefined> {
  let set
  try {
    set = await $.theme.set(lookFor(mode, true))
  } catch (error) {
    $.ui.log(`sternwarte: ${String(error)}`)
    set = await $.theme.set(lookFor(mode, false))
  }
  return set.isDrawn ? undefined : set.reason
}

const SAID: Record<OnMode, string> = {
  flach: 'Sternwarte an: flacher Black-&-Amethyst-Look wie in VS Code.',
  szene: 'Sternwarte an: Amethyst-Sternenhimmel als Hintergrund.',
}

// ---------------------------------------------------------------- hooks

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'sternwarte',
      description: 'Black-&-Amethyst-Theme: flach (wie VS Code), szene (Sternenhimmel) oder aus',
      argumentHint: '[flach|szene|aus]',
    })

    const mode = await storedMode($)
    if (mode !== 'aus') await apply($, mode).catch(error => $.ui.log(`sternwarte: ${String(error)}`))

    return next(e)
  })

  on('command.run', { command: 'sternwarte' }, async ($, e) => {
    const current = await storedMode($)
    const asked = modeFrom(e.args)
    if (e.args.trim() !== '' && asked === undefined) {
      return { text: `Unbekannt: "${e.args.trim()}". Möglich: /sternwarte flach, /sternwarte szene, /sternwarte aus.` }
    }
    // Bare /sternwarte toggles between the flat look and off.
    const mode: Mode = asked ?? (current === 'aus' ? 'flach' : 'aus')
    await keepMode($, mode)

    if (mode === 'aus') {
      await $.theme.clear()
      return { text: 'Sternwarte aus. Mit /sternwarte kommt sie zurück.' }
    }
    const reason = await apply($, mode)
    return { text: reason === undefined ? SAID[mode] : `${SAID[mode]} Hier wird aber nichts gezeichnet: ${reason}` }
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.props.scene !== SCENE_NAME || (e.surface !== 'desktop' && e.surface !== 'mobile')) return next(e)
    const { Svg } = $.ui.resolve(e)
    return <Svg source={SCENE} alt="Amethyst-Nachthimmel mit Nebeln, Sternen und einem Ringplaneten über einer kleinen Sternwarte" isInteractive />
  })
}
