import { useCallback, useEffect, useState } from 'react'

import BootSplash from '../components/boot/BootSplash'
import AnimatedMark from '../components/boot/AnimatedMark'
import type { BootLoadResult } from '../boot/bootMachine'

/**
 * Dev-only workbench for the boot splash (route: /__boot-preview).
 * It is not part of the production bundle: App.tsx only registers the route
 * when import.meta.env.DEV is true.
 *
 * The big frame runs the real BootSplash against a fake first load, so the
 * timing, waiting loop and reveal can be watched end to end. The controls
 * below cover the three awkward starts: data that is slow, a phone that is
 * offline, and a session the server has already rejected.
 */

type Scenario = 'ready' | 'slow' | 'offline' | 'rejected'

const SCENARIOS: Array<{ id: Scenario; label: string; note: string }> = [
  { id: 'ready', label: 'Ready', note: 'Data is instant: the mark, pulse and wordmark hold for 2.2s, then the app fades in.' },
  { id: 'slow', label: 'Slow data', note: 'Data arrives at 6.5s: the quiet waiting loop runs and the 5s hint appears.' },
  { id: 'offline', label: 'Offline', note: 'The load fails but the session stands: saved data is revealed after the hold.' },
  { id: 'rejected', label: 'Rejected session', note: 'The session has ended: the splash steps aside at once for the sign-in page.' },
]

const MARK_END_MS = 2200
const MARK_FRAMES = [0, 280, 620, 980, 1320, 1600, 1800, 2200]

function makeLoad(scenario: Scenario): () => Promise<BootLoadResult> {
  return () => {
    if (scenario === 'offline') return Promise.resolve('unreachable')
    if (scenario === 'rejected') return Promise.resolve('unauthorized')
    if (scenario === 'slow') {
      return new Promise((resolve) => {
        window.setTimeout(() => resolve('ok'), 6500)
      })
    }
    return new Promise((resolve) => {
      window.setTimeout(() => resolve('ok'), 250)
    })
  }
}

export default function BootPreview() {
  const [scenario, setScenario] = useState<Scenario>('ready')
  const [reduced, setReduced] = useState(false)
  const [run, setRun] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [inspect, setInspect] = useState(false)
  const [scrub, setScrub] = useState<number | null>(null)

  useEffect(() => {
    const before = document.title
    document.title = 'Boot preview · LivoraPulse'
    return () => { document.title = before }
  }, [])

  const restart = useCallback((next?: Scenario) => {
    if (next) setScenario(next)
    setPlaying(true)
    setRun((r) => r + 1)
  }, [])

  const load = useCallback(makeLoad(scenario), [scenario])
  const active = SCENARIOS.find((s) => s.id === scenario) ?? SCENARIOS[0]

  return (
    <div className="min-h-dvh flex flex-col bg-[#F5F5F5] text-[#0F172A]">
      <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-black/[0.06]">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#3D9A41]">Dev</span>
          <span className="text-[12px] font-semibold text-black/55">Boot splash preview</span>
        </div>
        <span className="text-[11px] text-black/35">Full sequence · draws, settles, waits, reveals</span>
      </header>

      <main className="flex-1 flex flex-col items-center px-6 py-8">
        <div className="w-full max-w-[520px]">
          {/* The app behind the splash, so the reveal fade has something to show */}
          <div className="relative w-full aspect-[4/5] sm:aspect-[16/11] overflow-hidden rounded-2xl border border-black/[0.08] bg-[#F5F5F5] shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
            <div className="absolute inset-0 p-5" aria-hidden="true">
              <div className="h-3 w-28 rounded-full bg-black/[0.08]" />
              <div className="mt-2 h-2.5 w-44 rounded-full bg-black/[0.05]" />
              <div className="mt-5 grid grid-cols-[1.1fr_1fr] gap-3">
                <div className="h-32 rounded-2xl border border-black/[0.07] bg-white" />
                <div className="h-32 rounded-2xl border border-black/[0.07] bg-white" />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-3">
                <div className="h-16 rounded-xl border border-black/[0.07] bg-white" />
                <div className="h-16 rounded-xl border border-black/[0.07] bg-white" />
                <div className="h-16 rounded-xl border border-black/[0.07] bg-white" />
              </div>
            </div>

            {playing ? (
              <BootSplash
                key={`${run}-${reduced ? 'still' : 'motion'}`}
                load={load}
                reducedMotion={reduced}
                inline
                onDone={() => setPlaying(false)}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-black/[0.02]">
                <button
                  type="button"
                  onClick={() => restart()}
                  className="h-10 px-5 rounded-full bg-[#2E7D32] text-white text-[13px] font-semibold active:scale-[0.98] transition-transform"
                >
                  Play again
                </button>
              </div>
            )}
          </div>

          <p className="mt-4 text-[12px] leading-relaxed text-black/45">{active.note}</p>
        </div>
      </main>

      <section className="border-t border-black/[0.06] bg-white/70 backdrop-blur px-4 py-4">
        <div className="mx-auto w-full max-w-[560px] space-y-4">
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-black/35">First load</div>
            <div className="flex flex-wrap gap-1.5">
              {SCENARIOS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => restart(s.id)}
                  className={`h-9 px-3.5 rounded-full text-[12px] font-semibold border transition-colors ${
                    scenario === s.id
                      ? 'bg-[#E8F5E9] border-[#3D9A41]/40 text-[#2E7D32]'
                      : 'bg-white border-black/10 text-black/60 hover:bg-black/[0.03]'
                  }`}
                  aria-pressed={scenario === s.id}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => restart()}
              className="h-9 px-4 rounded-full bg-[#2E7D32] text-white text-[13px] font-semibold active:scale-[0.98] transition-transform"
            >
              Replay
            </button>
            <label className="flex items-center gap-2 h-9 px-3 rounded-full bg-white border border-black/10 text-[13px] font-semibold text-black/60 cursor-pointer">
              <input
                type="checkbox"
                checked={reduced}
                onChange={(e) => { setReduced(e.target.checked); setPlaying(true); setRun((r) => r + 1) }}
                className="w-3.5 h-3.5"
              />
              Reduced motion
            </label>
            <label className="flex items-center gap-2 h-9 px-3 rounded-full bg-white border border-black/10 text-[13px] font-semibold text-black/60 cursor-pointer">
              <input
                type="checkbox"
                checked={inspect}
                onChange={(e) => setInspect(e.target.checked)}
                className="w-3.5 h-3.5"
              />
              Inspect mark frames
            </label>
          </div>

          {inspect && (
            <div className="rounded-2xl border border-black/[0.07] bg-white p-4">
              <div className="w-[150px] mx-auto">
                <AnimatedMark
                  key={`${run}-${scrub ?? 'live'}-${reduced ? 'still' : 'motion'}`}
                  freezeMs={scrub ?? undefined}
                  reducedMotion={reduced}
                />
              </div>
              <div className="mt-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-black/35">Scrub</span>
                  <span className="text-[11px] tabular-nums text-black/35">{scrub == null ? `${MARK_END_MS} ms` : `${scrub} ms`}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={MARK_END_MS}
                  step={10}
                  value={scrub ?? MARK_END_MS}
                  onChange={(e) => setScrub(Number(e.target.value))}
                  className="w-full"
                  aria-label="Scrub the mark animation"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {MARK_FRAMES.map((ms) => (
                    <button
                      key={ms}
                      type="button"
                      onClick={() => setScrub(ms)}
                      className={`h-7 px-2.5 rounded-full text-[11px] font-semibold tabular-nums transition-colors ${
                        scrub === ms ? 'bg-[#3D9A41] text-white' : 'bg-black/[0.05] text-black/50 hover:bg-black/[0.08]'
                      }`}
                    >
                      {ms} ms
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => { setScrub(null); setRun((r) => r + 1) }}
                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold bg-black/[0.05] text-black/50 hover:bg-black/[0.08]"
                  >
                    Live
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
