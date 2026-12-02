import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Offline is a first-class way to use the app: every request fails, and none
// of that may sign anyone out or leave the first screen blank.
vi.mock('../api/client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(async () => ({ success: true })),
  apiPut: vi.fn(async () => ({ success: true })),
  apiDel: vi.fn(async () => ({ success: true })),
}))

import { apiGet } from '../api/client'
import { useAppStore } from './useAppStore'
import { useAuthStore } from './useAuthStore'
import { selectLifePulseScore, selectScoreReady } from './selectors'

function withConnection(onLine: boolean) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine },
    configurable: true,
    writable: true,
  })
}

beforeEach(() => {
  localStorage.setItem('lp_access_token', 'access-token')
  localStorage.setItem('lp_refresh_token', 'refresh-token')
  useAuthStore.setState({ accessToken: 'access-token', isAuthenticated: true, status: 'idle' })
  vi.mocked(apiGet).mockReset()
})

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'navigator')
})

describe('signing in while offline', () => {
  it('skips the /me request and keeps the saved session', async () => {
    withConnection(false)

    const result = await useAuthStore.getState().loadMe()

    expect(result).toBe('unreachable')
    expect(apiGet).not.toHaveBeenCalled()
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
    expect(localStorage.getItem('lp_access_token')).toBe('access-token')
  })

  it('never signs anyone out when the request cannot be made', async () => {
    withConnection(true)
    vi.mocked(apiGet).mockRejectedValueOnce(Object.assign(new Error('offline'), { offline: true }))

    const result = await useAuthStore.getState().loadMe()

    expect(result).toBe('unreachable')
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
    expect(localStorage.getItem('lp_refresh_token')).toBe('refresh-token')
  })

  it('still reports a session the server has rejected', async () => {
    withConnection(true)
    vi.mocked(apiGet).mockRejectedValueOnce(
      Object.assign(new Error('Your session has ended.'), { status: 401, sessionEnded: true }),
    )

    const result = await useAuthStore.getState().loadMe()

    expect(result).toBe('unauthorized')
  })
})

describe('the last known score', () => {
  it('survives a refresh that cannot reach the server', async () => {
    useAppStore.setState((s) => ({
      dashboard: { ...s.dashboard, score: 74, scoreReady: true, insight: 'Steady week.' },
      meta: { lastUpdatedAt: Date.now() },
    }))
    vi.mocked(apiGet).mockRejectedValue(Object.assign(new Error('offline'), { offline: true }))

    await useAppStore.getState().hydrateFromApi()

    expect(selectScoreReady(useAppStore.getState())).toBe(true)
    expect(selectLifePulseScore(useAppStore.getState())).toBe(74)
  })

  it('is kept on the phone so an offline start shows it, not a skeleton', () => {
    useAppStore.setState((s) => ({
      dashboard: { ...s.dashboard, score: 74, scoreReady: true, insight: 'Steady week.' },
    }))

    const partialize = useAppStore.persist.getOptions().partialize!
    const saved = partialize(useAppStore.getState()) as {
      dashboard?: { score?: number; scoreReady?: boolean; loading?: boolean }
    }

    expect(saved.dashboard?.score).toBe(74)
    expect(saved.dashboard?.scoreReady).toBe(true)
    expect(saved.dashboard?.loading).toBe(false)
  })

  it('is still a skeleton before any score has ever arrived', () => {
    useAppStore.setState((s) => ({ dashboard: { ...s.dashboard, score: 0, scoreReady: undefined } }))

    expect(selectScoreReady(useAppStore.getState())).toBe(false)
    expect(selectLifePulseScore(useAppStore.getState())).toBe(0)
  })

  it('is shown once a cached score is restored', () => {
    useAppStore.setState((s) => ({ dashboard: { ...s.dashboard, score: 61, scoreReady: true } }))

    expect(selectScoreReady(useAppStore.getState())).toBe(true)
    expect(selectLifePulseScore(useAppStore.getState())).toBe(61)
  })
})
