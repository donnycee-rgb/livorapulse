import React, { useCallback, useEffect, useRef, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import App from './App'
import AppToaster from './components/ui/Toaster'
import BootSplash from './components/boot/BootSplash'
import {
  peekBootRequest, requestBoot, shouldPlayColdStart, subscribeBoot, takeBootRequest, type BootLoadResult,
} from './boot/bootMachine'
import { useThemeSync } from './hooks/useThemeSync'
import { useAuthStore } from './store/useAuthStore'
import { readGoogleReturn } from './auth/googleReturn'
import { useAppStore } from './store/useAppStore'
import { usePendingWalkSync } from './hooks/usePendingWalkSync'
import { flushOutbox } from './offline/outbox'
import { useOutboxSync } from './offline/useOutboxSync'
import { registerServiceWorker } from './offline/registerServiceWorker'
import { pullSleepSession } from './lib/sleepSync'
import './styles/globals.css'
// Catch the browser's "can install" signal from the very start (see lib/install.ts)
import './lib/install'

function Root() {
  useThemeSync()

  const loadMe = useAuthStore((s) => s.loadMe)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const hydrateFromApi = useAppStore((s) => s.hydrateFromApi)
  const syncDashboardScore = useAppStore((s) => s.syncDashboardScore)
  const [authReady, setAuthReady] = useState(() => useAuthStore.persist.hasHydrated())
  const [booting, setBooting] = useState(() => peekBootRequest() != null)
  const appRef = useRef<HTMLDivElement>(null)

  // Upload walks that were saved on this phone while offline or signed out
  usePendingWalkSync()

  // Wait for auth store hydration
  useEffect(() => {
    const unsub = useAuthStore.persist.onFinishHydration(() => setAuthReady(true))
    setAuthReady(useAuthStore.persist.hasHydrated())
    return () => unsub()
  }, [])

  // A splash can be asked for before this mounts (cold start, read at module
  // level) or later (after a sign-in). The module-level played flag means only
  // the first request can win.
  useEffect(() => {
    const sync = () => {
      if (peekBootRequest() == null) return
      takeBootRequest()
      setBooting(true)
    }
    sync()
    return subscribeBoot(sync)
  }, [])

  // Keep the app underneath still while the splash is up: no scrolling, no
  // taps, and nothing for a screen reader to wander into.
  useEffect(() => {
    if (!booting) return
    const el = appRef.current
    if (!el) return
    el.setAttribute('inert', '')
    el.setAttribute('aria-hidden', 'true')
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.removeAttribute('inert')
      el.removeAttribute('aria-hidden')
      document.body.style.overflow = previousOverflow
    }
  }, [booting])

  // One dashboard load at a time. The boot splash, the outbox sync, coming
  // back to the tab and StrictMode's second effect run all share this promise.
  const refreshInFlight = useRef<Promise<void> | null>(null)
  const refresh = useCallback((): Promise<void> => {
    if (refreshInFlight.current) return refreshInFlight.current
    const run = Promise.allSettled([
      hydrateFromApi(),
      syncDashboardScore(),
      pullSleepSession(),
    ]).then(() => undefined)
    refreshInFlight.current = run
    void run.finally(() => {
      if (refreshInFlight.current === run) refreshInFlight.current = null
    })
    return run
  }, [hydrateFromApi, syncDashboardScore])

  // The splash owns the first profile + data load. The result tells it whether
  // to reveal the app (ok/offline) or step aside because the session ended.
  const bootLoadInFlight = useRef<Promise<BootLoadResult> | null>(null)
  const bootLoad = useCallback((): Promise<BootLoadResult> => {
    if (!bootLoadInFlight.current) {
      bootLoadInFlight.current = loadMe().then(async (result) => {
        if (result === 'ok') await refresh()
        return result
      })
    }
    return bootLoadInFlight.current
  }, [loadMe, refresh])

  // Verify the token is still valid and load the first screen's data
  useEffect(() => {
    if (!authReady) return
    void bootLoad()
  }, [authReady, bootLoad])

  // Upload logs saved on this phone while offline, whenever possible
  useOutboxSync(refresh)

  // Pull data once authenticated. Logs still waiting on the phone go up
  // first, so the server's copy already includes them.
  useEffect(() => {
    if (!isAuthenticated) return
    flushOutbox().catch(() => null).finally(refresh)
  }, [isAuthenticated, refresh])

  // Coming back to the app (switching from another app or tab, unlocking the
  // phone) pulls fresh data, so what was logged on another device shows here
  // too. Not more than once every 20 seconds; always on a new day (a new week
  // starts the charts again on Monday). This never starts the splash.
  useEffect(() => {
    if (!isAuthenticated) return
    let loadedOn = new Date().toDateString()
    let loadedAt = Date.now()
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      const today = new Date().toDateString()
      if (today === loadedOn && Date.now() - loadedAt < 20000) return
      loadedOn = today
      loadedAt = Date.now()
      flushOutbox().catch(() => null).finally(refresh)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [isAuthenticated, refresh])

  const finishBoot = useCallback(() => setBooting(false), [])

  return (
    <>
      <div ref={appRef}>
        <App />
        <AppToaster />
      </div>
      {booting && authReady && <BootSplash load={bootLoad} onDone={finishBoot} />}
    </>
  )
}

// An address like "https://site//dashboard?code=..." (a link built from a URL
// ending in "/") matches no route and shows "Page not found". Repair it before
// the router reads it, keeping the query (e.g. Google sign-in's ?code=).
if (window.location.pathname.startsWith('//')) {
  const { pathname, search, hash } = window.location
  window.history.replaceState(window.history.state, '', pathname.replace(/^\/+/, '/') + search + hash)
}

// Back from Google sign-in: take the one-time code now, before the router and
// the dashboard's sign-in guard run (the guard would redirect to /login and
// drop it). Pages show "Signing you in" until the exchange finishes.
const googleCode = readGoogleReturn(window.location)
if (googleCode) {
  window.history.replaceState(null, '', '/dashboard') // keep the code out of the address bar and history
  void useAuthStore.getState().completeGoogleSignIn(googleCode)
}

// A cold start shows the splash only when someone is already saved on this
// phone. Public links and signed-out visitors go straight in; a Google return
// asks for it from the auth store once the exchange has succeeded.
if (shouldPlayColdStart({
  pathname: window.location.pathname,
  isAuthenticated: useAuthStore.getState().isAuthenticated,
})) {
  requestBoot('cold')
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Root />
    </BrowserRouter>
  </React.StrictMode>,
)
// Keep the app's files on the phone so it opens without a connection
registerServiceWorker()
