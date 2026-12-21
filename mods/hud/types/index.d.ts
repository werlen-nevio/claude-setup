/** One rate-limit window as the last API response reported it. */
export type HudLimit = { kind: string; percentUsed: number; resetsAt?: string }

/** What the band draws, published only when it changes. */
export type HudSnap = {
  /** The model id, as `$.session.model()` spells it. */
  model?: string
  /** The main loop's effort, once a request has run. */
  effort?: string
  ctxPercent?: number
  ctxTokens?: number
  ctxWindow?: number
  limits: HudLimit[]
  costUsd?: number
  /** When the session began (ms), for "seit 42m". */
  startedAt?: number
  isRepo: boolean
  branch?: string
  /** Staged, changed, new and conflicted entries together. */
  changed: number
  ahead: number
  behind: number
  /** The current minute, so countdowns redraw once a minute. */
  minute: number
}

declare module 'claude-code' {
  interface PluginState {
    hud: { snap: HudSnap | null; isHidden: boolean }
  }
}
