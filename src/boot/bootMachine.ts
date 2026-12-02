// ─── The boot splash decision and timing ────────────────────────────────────
// The splash is deliberately *not* a router page: it sits above the app, owns
// the first data load, and then hands over to a populated screen. This module
// keeps the rules (when it may play) and the clock (how long it stays) free of
// React and the DOM so they can be tested directly, including against React
// StrictMode's double effects.

/** Shortest hold, so the drawing completes even when the data is instant. */
export const MIN_MS = 2200
/** After this long without data, the splash quietly admits it is waiting. */
export const SLOW_HINT_MS = 5000
/** Never hold the app hostage behind a slow or dead request. */
export const CAP_MS = 8000
/** Matches the reveal fade in globals.css. */
export const FADE_MS = 450
/** Reduced motion skips the drawing; still give the mark a beat to register. */
export const REDUCED_MOTION_MIN_MS = 700

/** What the first load found. `unreachable` still reveals the offline app. */
export type BootLoadResult = 'ok' | 'unauthorized' | 'unreachable'

export type BootReason = 'cold' | 'login' | 'google'

export type BootPhase = 'drawing' | 'waiting' | 'fading' | 'done'

export type BootSnapshot = {
  phase: BootPhase
  /** True after SLOW_HINT_MS while the data is still on its way. */
  slow: boolean
}

// ---------------------------------------------------------------------------
// When a splash may play
// ---------------------------------------------------------------------------

/** Public pages that are opened from a link must never be covered. */
export function isBootExcludedPath(pathname: string): boolean {
  return pathname === '/reset-password' || pathname.startsWith('/shared/summary/')
}

/**
 * A cold start earns the splash only when someone is already signed in.
 * Logged-out visitors, shared summaries and reset links go straight in.
 */
export function shouldPlayColdStart(input: {
  pathname: string
  isAuthenticated: boolean
  alreadyPlayed?: boolean
}): boolean {
  if (input.alreadyPlayed) return false
  if (isBootExcludedPath(input.pathname)) return false
  return input.isAuthenticated
}

// ---------------------------------------------------------------------------
// One playlist per page load
//
// The flag lives in the module, not sessionStorage: a route change, a tab
// switch or a StrictMode remount can never replay it, and it also keeps the
// splash from reappearing when the same tab signs in again.
// ---------------------------------------------------------------------------

let played = false
let pending: BootReason | null = null
const listeners = new Set<() => void>()

/** Claim the one splash for this page load. Returns false if it already ran. */
export function requestBoot(reason: BootReason): boolean {
  if (played) return false
  played = true
  pending = reason
  for (const listener of [...listeners]) listener()
  return true
}

/** The reason waiting to be picked up, without consuming it (safe in React state initialisers). */
export function peekBootRequest(): BootReason | null {
  return pending
}

/** Consume the waiting reason. */
export function takeBootRequest(): BootReason | null {
  const reason = pending
  pending = null
  return reason
}

export function hasBootPlayed(): boolean {
  return played
}

export function subscribeBoot(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Tests only: forget the playlist between cases. */
export function resetBootState(): void {
  played = false
  pending = null
  listeners.clear()
}

// ---------------------------------------------------------------------------
// The clock
// ---------------------------------------------------------------------------

export function minimumBootMs(reducedMotion: boolean): number {
  return reducedMotion ? REDUCED_MOTION_MIN_MS : MIN_MS
}

export type BootRunOptions = {
  /** The shared first load. Must not throw: a rejection is treated as offline. */
  load: () => Promise<BootLoadResult>
  reducedMotion?: boolean
  onChange?: (snapshot: BootSnapshot) => void
  onDone?: () => void
}

/**
 * Runs one splash and returns a cancel function.
 *
 * The reveal starts when *both* the minimum hold and the first load are done,
 * or at CAP_MS at the latest. An ended session reveals at once — holding a
 * splash over the sign-in page helps nobody. `onChange` is called with every
 * phase change and `onDone` exactly once, after the fade.
 */
export function runBoot({
  load,
  reducedMotion = false,
  onChange,
  onDone,
}: BootRunOptions): () => void {
  let phase: BootPhase = 'drawing'
  let slow = false
  let finished = false
  let loadSettled = false
  let minElapsed = false
  let forced = false
  let fading = false

  let minTimer: ReturnType<typeof setTimeout> | undefined
  let slowTimer: ReturnType<typeof setTimeout> | undefined
  let capTimer: ReturnType<typeof setTimeout> | undefined
  let fadeTimer: ReturnType<typeof setTimeout> | undefined

  const emit = () => {
    if (!finished) onChange?.({ phase, slow })
  }

  const clearTimers = () => {
    if (minTimer) clearTimeout(minTimer)
    if (slowTimer) clearTimeout(slowTimer)
    if (capTimer) clearTimeout(capTimer)
  }

  const startFade = () => {
    if (finished || fading) return
    fading = true
    clearTimers()
    phase = 'fading'
    emit()
    fadeTimer = setTimeout(() => {
      finished = true
      phase = 'done'
      onChange?.({ phase, slow })
      onDone?.()
    }, FADE_MS)
  }

  const maybeReveal = () => {
    if (finished || fading) return
    if (forced || (loadSettled && minElapsed)) startFade()
  }

  emit()

  minTimer = setTimeout(() => {
    minElapsed = true
    if (!fading && !finished && !loadSettled && !forced) {
      phase = 'waiting'
      emit()
    }
    maybeReveal()
  }, minimumBootMs(reducedMotion))

  slowTimer = setTimeout(() => {
    if (finished || fading) return
    slow = true
    emit()
  }, SLOW_HINT_MS)

  capTimer = setTimeout(() => {
    forced = true
    maybeReveal()
  }, CAP_MS)

  load().then(
    (result) => {
      if (finished) return
      loadSettled = true
      if (result === 'unauthorized') forced = true
      maybeReveal()
    },
    () => {
      // The load is expected to resolve, but a surprise rejection must still
      // hand the app over after the normal minimum instead of hanging.
      if (finished) return
      loadSettled = true
      maybeReveal()
    },
  )

  return () => {
    finished = true
    clearTimers()
    if (fadeTimer) clearTimeout(fadeTimer)
  }
}
