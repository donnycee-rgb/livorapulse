import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { apiGet, apiPost } from '../api/client'
import {
  clearTokens, getAccessToken, getRefreshToken, onTokensChanged, setAccessTokenOnly, setSessionExpiredHandler, setTokens,
} from '../api/session'
import { requestBoot, type BootLoadResult } from '../boot/bootMachine'

export type AuthUser = {
  id: string
  name: string
  email: string
  /** null until the email is confirmed; missing on copies saved before this existed */
  emailVerifiedAt?: string | null
  avatarUrl?: string | null
  preferences?: {
    theme: 'light' | 'dark'
    units: 'metric' | 'imperial'
    notificationsEnabled: boolean
    focusMode: boolean
  } | null
  profile?: {
    onboardingComplete: boolean
    primaryGoal?: string
    goals?: string[]
    /** Walking journey: where it starts and its stops (lib/walkRoute.ts) */
    walkArea?: string | null
    walkRoute?: Array<{ name: string; km: number }> | null
    goalStepsPerDay?: number
    goalSleepHours?: number
    goalScreenMinutes?: number
    goalFocusMinutes?: number
    goalEcoActionsPerDay?: number
    goalSocialMinutes?: number
    goalEntertainmentMinutes?: number
    goalCaloriesPerDay?: number
    hasDisability?: boolean
    gender?: string
    /** Show the cycle tracker; null/undefined = the default (on for women only) */
    cycleTracking?: boolean | null
    dateOfBirth?: string
    heightCm?: number | null
    weightKg?: number | null
  } | null
}

type AuthState = {
  accessToken: string | null
  user: AuthUser | null
  isAuthenticated: boolean
  onboardingComplete: boolean
  status: 'idle' | 'loading'
  lastAssessmentAt: number | null
  /** True once the profile has been loaded from the server this session (not persisted) —
   *  until then onboardingComplete may be a stale copy from the last visit */
  profileLoaded: boolean
  /** Right after sign-up: whether the confirmation code email went out (not saved) */
  verificationSent: boolean | null
  /** Back from Google and exchanging the one-time code (not saved): pages wait instead of redirecting */
  oauthPending: boolean

  setToken: (token: string | null) => void
  setLastAssessmentAt: (ts: number) => void
  setOnboardingComplete: (val: boolean) => void
  /** Update fields of the signed-in person's profile here (after the server saved them) */
  patchProfile: (patch: Partial<NonNullable<AuthUser['profile']>>) => void
  logout: () => void
  register: (input: { name: string; email: string; password: string }) => Promise<void>
  login: (input: { email: string; password: string }) => Promise<void>
  loginWithGoogle: () => void
  /** Finish Google sign-in with the one-time code from /dashboard?code=... (see auth/googleReturn.ts) */
  completeGoogleSignIn: (code: string) => Promise<void>
  forgotPassword: (email: string) => Promise<void>
  verifyEmail: (code: string) => Promise<void>
  resendVerification: () => Promise<void>
  resetPassword: (token: string, password: string) => Promise<void>
  loadMe: () => Promise<BootLoadResult>
  hydrateFromApi: () => Promise<void>
}

const STORAGE_KEY = 'livorapulse-auth-v1'
const APP_STORE_KEY = 'livorapulse-store-v1'

function clearAppStore() {
  localStorage.removeItem(APP_STORE_KEY)
}

// One /me request at a time. The boot splash, StrictMode's second effect run
// and a just-finished sign-in all ask for the profile at once; they share it.
let meInFlight: Promise<BootLoadResult> | null = null

/** The browser already knows there is no connection (see loadMe). */
function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      user: null,
      isAuthenticated: false,
      onboardingComplete: false,
      status: 'idle',
      lastAssessmentAt: null,
      profileLoaded: false,
      verificationSent: null,
      oauthPending: false,

      setToken: (token) => {
        if (token) setAccessTokenOnly(token)
        else clearTokens()
        set({ accessToken: token, isAuthenticated: token !== null })
      },

      setOnboardingComplete: (val) => set({ onboardingComplete: val }),

      patchProfile: (patch) => {
        const user = get().user
        if (!user) return
        set({ user: { ...user, profile: { onboardingComplete: true, ...user.profile, ...patch } } })
      },

      logout: () => {
        // Revoke the refresh token on the server too (best effort — sign-out happens either way)
        const refreshToken = getRefreshToken()
        if (refreshToken) apiPost('/api/auth/logout', { refreshToken }, false).catch(() => null)
        clearTokens()
        localStorage.removeItem(STORAGE_KEY)
        clearAppStore()
        set({
          accessToken: null,
          user: null,
          isAuthenticated: false,
          onboardingComplete: false,
          profileLoaded: false,
          status: 'idle',
        })
        window.location.href = '/login'
      },

      setLastAssessmentAt: (ts) => set({ lastAssessmentAt: ts }),
      hydrateFromApi: async () => {},

      loginWithGoogle: () => {
        const apiBase = import.meta.env.VITE_API_URL ?? ''
        window.location.href = `${apiBase}/api/auth/google`
      },

      completeGoogleSignIn: async (code) => {
        set({ oauthPending: true })
        clearAppStore() // like password login: never show the previous account's data
        try {
          const res = await apiPost<{ success: boolean; accessToken: string; refreshToken: string }>(
            '/api/auth/exchange', { code }, false,
          )
          setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken })
          set({ accessToken: res.accessToken, isAuthenticated: true, oauthPending: false })
          // Google opened this page load without a local session; now that the
          // exchange has succeeded, this is a sign-in worth the splash.
          requestBoot('google')
          get().loadMe().catch(() => null)
        } catch {
          set({ oauthPending: false })
          window.location.replace('/login?error=oauth_failed')
        }
      },

      register: async ({ name, email, password }) => {
        set({ status: 'loading' })
        clearAppStore()
        try {
          const res = await apiPost<{
            success: boolean
            accessToken: string
            refreshToken: string
            user: AuthUser
            verificationSent?: boolean
          }>('/api/auth/register', { name, email, password }, false)
          setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken })
          set({
            user: res.user, status: 'idle', isAuthenticated: true, onboardingComplete: false, profileLoaded: true,
            verificationSent: res.verificationSent ?? null,
          })
          // Load full profile immediately after register
          get().loadMe().catch(() => null)
        } catch (e) {
          set({ status: 'idle' })
          throw e
        }
      },

      login: async ({ email, password }) => {
        set({ status: 'loading' })
        clearAppStore()
        try {
          const res = await apiPost<{
            success: boolean
            accessToken: string
            refreshToken: string
            user: AuthUser
          }>('/api/auth/login', { email, password }, false)
          setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken })
          const onboardingComplete = res.user.profile?.onboardingComplete ?? false
          set({ user: res.user, status: 'idle', isAuthenticated: true, onboardingComplete })
          // Password sign-in always earns the one splash for this page load;
          // registration deliberately does not.
          requestBoot('login')
          // Load full profile (includes gender, goals etc.) immediately after login
          get().loadMe().catch(() => null)
        } catch (e) {
          set({ status: 'idle' })
          throw e
        }
      },

      forgotPassword: async (email) => {
        set({ status: 'loading' })
        try {
          await apiPost('/api/auth/forgot-password', { email }, false)
          set({ status: 'idle' })
        } catch (e) {
          set({ status: 'idle' })
          throw e
        }
      },

      verifyEmail: async (code) => {
        await apiPost('/api/auth/verify-email', { code })
        const user = get().user
        if (user) set({ user: { ...user, emailVerifiedAt: new Date().toISOString() } })
        await get().loadMe()
      },

      resendVerification: async () => {
        await apiPost('/api/auth/resend-verification')
      },

      resetPassword: async (token, password) => {
        await apiPost('/api/auth/reset-password', { token, password }, false)
      },

      loadMe: async () => {
        if (!get().accessToken && !getAccessToken()) return 'unauthorized'
        if (meInFlight) return meInFlight

        // Offline is a normal way to use the app, not a failure to wait on.
        // Skip a request that cannot succeed: the saved data is already on the
        // phone and the outbox sends anything new when the connection returns.
        if (isOffline()) {
          set({ status: 'idle' })
          return 'unreachable'
        }

        const run = (async (): Promise<BootLoadResult> => {
          set({ status: 'loading' })
          try {
            const res = await apiGet<{ success: boolean; data: AuthUser }>('/api/auth/me')
            const onboardingComplete = res.data.profile?.onboardingComplete ?? false
            set({ user: res.data, status: 'idle', isAuthenticated: true, onboardingComplete, profileLoaded: true })
            return 'ok'
          } catch (error) {
            // Signing out happens only when the session can't be renewed (the
            // API client handles that). Being offline must never sign anyone
            // out, so this only reports what happened; it never clears tokens.
            set({ status: 'idle' })
            const err = error as { status?: number; offline?: boolean; sessionEnded?: boolean }
            if (err?.offline) return 'unreachable'
            if (err?.status === 401 || err?.sessionEnded) return 'unauthorized'
            return 'unreachable'
          }
        })()

        meInFlight = run
        try {
          return await run
        } finally {
          if (meInFlight === run) meInFlight = null
        }
      },
    }),
    {
      name: STORAGE_KEY,
      partialize: (s) => ({
        accessToken: s.accessToken,
        user: s.user,
        isAuthenticated: s.isAuthenticated,
        onboardingComplete: s.onboardingComplete,
        lastAssessmentAt: s.lastAssessmentAt,
      }),
    },
  ),
)

// Keep the store in step when the API client renews the session
onTokensChanged((accessToken) => {
  if (accessToken && useAuthStore.getState().accessToken !== accessToken) useAuthStore.setState({ accessToken })
})

// The session couldn't be renewed: sign out locally and go to the sign-in page
setSessionExpiredHandler(() => {
  if (useAuthStore.getState().isAuthenticated) useAuthStore.getState().logout()
})
