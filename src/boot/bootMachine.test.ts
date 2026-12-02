import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  CAP_MS,
  FADE_MS,
  MIN_MS,
  REDUCED_MOTION_MIN_MS,
  SLOW_HINT_MS,
  hasBootPlayed,
  isBootExcludedPath,
  peekBootRequest,
  requestBoot,
  resetBootState,
  runBoot,
  shouldPlayColdStart,
  subscribeBoot,
  takeBootRequest,
  type BootLoadResult,
  type BootSnapshot,
} from './bootMachine'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

function harness(
  load: () => Promise<BootLoadResult>,
  options: { reducedMotion?: boolean } = {},
) {
  const snapshots: BootSnapshot[] = []
  const onDone = vi.fn()
  const cancel = runBoot({
    load,
    reducedMotion: options.reducedMotion,
    onChange: (snapshot) => snapshots.push(snapshot),
    onDone,
  })
  return {
    snapshots,
    onDone,
    cancel,
    phase: () => snapshots[snapshots.length - 1]?.phase,
    slow: () => snapshots[snapshots.length - 1]?.slow,
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  resetBootState()
})

afterEach(() => {
  vi.useRealTimers()
  resetBootState()
})

describe('constants', () => {
  it('keeps the agreed timing', () => {
    expect(MIN_MS).toBe(2200)
    expect(SLOW_HINT_MS).toBe(5000)
    expect(CAP_MS).toBe(8000)
    expect(FADE_MS).toBe(450)
    expect(REDUCED_MOTION_MIN_MS).toBe(700)
  })
})

describe('when the splash may play', () => {
  it('plays on a cold start with a saved session', () => {
    expect(shouldPlayColdStart({ pathname: '/dashboard', isAuthenticated: true })).toBe(true)
  })

  it('never plays for a logged-out visitor', () => {
    expect(shouldPlayColdStart({ pathname: '/dashboard', isAuthenticated: false })).toBe(false)
    expect(shouldPlayColdStart({ pathname: '/', isAuthenticated: false })).toBe(false)
  })

  it('never plays twice in one page load', () => {
    expect(shouldPlayColdStart({ pathname: '/dashboard', isAuthenticated: true, alreadyPlayed: true })).toBe(false)
  })

  it('leaves reset and shared summary links alone', () => {
    expect(isBootExcludedPath('/reset-password')).toBe(true)
    expect(isBootExcludedPath('/shared/summary/abc123')).toBe(true)
    expect(isBootExcludedPath('/dashboard')).toBe(false)
    expect(shouldPlayColdStart({ pathname: '/reset-password', isAuthenticated: true })).toBe(false)
    expect(shouldPlayColdStart({ pathname: '/shared/summary/abc123', isAuthenticated: true })).toBe(false)
  })
})

describe('the one-play flag', () => {
  it('accepts a single request and notifies listeners once', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeBoot(listener)

    expect(requestBoot('cold')).toBe(true)
    expect(requestBoot('login')).toBe(false)
    expect(requestBoot('google')).toBe(false)

    expect(listener).toHaveBeenCalledTimes(1)
    expect(hasBootPlayed()).toBe(true)
    expect(peekBootRequest()).toBe('cold')
    expect(takeBootRequest()).toBe('cold')
    expect(peekBootRequest()).toBeNull()
    expect(takeBootRequest()).toBeNull()

    unsubscribe()
    expect(requestBoot('login')).toBe(false)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('forgets everything between page loads (tests only)', () => {
    requestBoot('login')
    resetBootState()
    expect(hasBootPlayed()).toBe(false)
    expect(peekBootRequest()).toBeNull()
    expect(requestBoot('cold')).toBe(true)
  })
})

describe('runBoot timing', () => {
  it('holds the full minimum even when the data is instant', async () => {
    const boot = harness(() => Promise.resolve('ok'))
    await vi.advanceTimersByTimeAsync(0)

    expect(boot.phase()).toBe('drawing')
    expect(boot.snapshots.map((s) => s.phase)).not.toContain('waiting')

    await vi.advanceTimersByTimeAsync(MIN_MS - 1)
    expect(boot.phase()).toBe('drawing')

    await vi.advanceTimersByTimeAsync(1)
    expect(boot.phase()).toBe('fading')
    expect(boot.onDone).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(FADE_MS - 1)
    expect(boot.phase()).toBe('fading')

    await vi.advanceTimersByTimeAsync(1)
    expect(boot.phase()).toBe('done')
    expect(boot.onDone).toHaveBeenCalledTimes(1)
  })

  it('waits for data that arrives after the minimum, then reveals', async () => {
    const load = deferred<BootLoadResult>()
    const boot = harness(() => load.promise)

    await vi.advanceTimersByTimeAsync(MIN_MS)
    expect(boot.phase()).toBe('waiting')

    await vi.advanceTimersByTimeAsync(1800) // 4.0s total
    expect(boot.phase()).toBe('waiting')

    load.resolve('ok')
    await vi.advanceTimersByTimeAsync(0)
    expect(boot.phase()).toBe('fading')

    await vi.advanceTimersByTimeAsync(FADE_MS)
    expect(boot.phase()).toBe('done')
    expect(boot.onDone).toHaveBeenCalledTimes(1)
  })

  it('shows the slow hint at 5s and never holds past the 8s cap', async () => {
    const load = deferred<BootLoadResult>()
    const boot = harness(() => load.promise)

    await vi.advanceTimersByTimeAsync(SLOW_HINT_MS - 1)
    expect(boot.slow()).toBe(false)
    expect(boot.phase()).toBe('waiting')

    await vi.advanceTimersByTimeAsync(1)
    expect(boot.slow()).toBe(true)

    await vi.advanceTimersByTimeAsync(CAP_MS - SLOW_HINT_MS)
    expect(boot.phase()).toBe('fading')

    await vi.advanceTimersByTimeAsync(FADE_MS)
    expect(boot.phase()).toBe('done')
    expect(boot.onDone).toHaveBeenCalledTimes(1)

    // A load that finally answers after the cap must not run the splash again
    load.resolve('ok')
    await vi.advanceTimersByTimeAsync(MIN_MS)
    expect(boot.onDone).toHaveBeenCalledTimes(1)
    expect(boot.phase()).toBe('done')
  })

  it('steps aside at once when the session has ended', async () => {
    const boot = harness(() => Promise.resolve('unauthorized'))
    await vi.advanceTimersByTimeAsync(0)

    expect(boot.phase()).toBe('fading')
    expect(MIN_MS).toBeGreaterThan(0) // the minimum is deliberately skipped

    await vi.advanceTimersByTimeAsync(FADE_MS)
    expect(boot.phase()).toBe('done')
    expect(boot.onDone).toHaveBeenCalledTimes(1)
  })

  it('still holds the minimum when the connection is the problem', async () => {
    const boot = harness(() => Promise.resolve('unreachable'))
    await vi.advanceTimersByTimeAsync(0)
    expect(boot.phase()).toBe('drawing')

    await vi.advanceTimersByTimeAsync(MIN_MS - 1)
    expect(boot.phase()).toBe('drawing')

    await vi.advanceTimersByTimeAsync(1)
    expect(boot.phase()).toBe('fading')
  })

  it('treats a surprise rejection as offline rather than hanging', async () => {
    const boot = harness(() => Promise.reject(new Error('boom')))
    await vi.advanceTimersByTimeAsync(0)
    expect(boot.phase()).toBe('drawing')

    await vi.advanceTimersByTimeAsync(MIN_MS)
    expect(boot.phase()).toBe('fading')
  })

  it('uses the shorter minimum under reduced motion', async () => {
    const boot = harness(() => Promise.resolve('ok'), { reducedMotion: true })
    await vi.advanceTimersByTimeAsync(0)

    await vi.advanceTimersByTimeAsync(REDUCED_MOTION_MIN_MS - 1)
    expect(boot.phase()).toBe('drawing')

    await vi.advanceTimersByTimeAsync(1)
    expect(boot.phase()).toBe('fading')
  })

  it('stops cleanly when cancelled', async () => {
    const boot = harness(() => Promise.resolve('ok'))
    await vi.advanceTimersByTimeAsync(0)
    boot.cancel()

    await vi.advanceTimersByTimeAsync(CAP_MS + FADE_MS + 1000)
    expect(boot.onDone).not.toHaveBeenCalled()
    expect(boot.phase()).toBe('drawing')
  })
})
