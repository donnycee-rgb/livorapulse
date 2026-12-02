import { useEffect, useState } from 'react'
import AnimatedMark from '../components/boot/AnimatedMark'

/**
 * Dev-only workbench for the boot splash (route: /__boot-preview).
 * It is not part of the production bundle: App.tsx only registers the route
 * when import.meta.env.DEV is true.
 *
 * Right now it lets us inspect Phase A (the mark drawing itself): replay,
 * scrub through the animation frame by frame, and check the reduced-motion
 * version. The slow-data / offline / rejected-session switches join it when
 * the boot machine exists.
 */

const END_MS = 1600
const FRAMES = [0, 280, 620, 980, 1320, END_MS]

export default function BootPreview() {
  const [run, setRun] = useState(0)
  const [scrub, setScrub] = useState<number | null>(null)
  const [reduced, setReduced] = useState(false)
  const [loop, setLoop] = useState(false)
  const [original, setOriginal] = useState(false)

  useEffect(() => {
    const before = document.title
    document.title = 'Boot preview · LivoraPulse'
    return () => { document.title = before }
  }, [])

  useEffect(() => {
    if (!loop || scrub != null || reduced) return
    const timer = window.setInterval(() => setRun((r) => r + 1), 2200)
    return () => window.clearInterval(timer)
  }, [loop, scrub, reduced])

  const replay = () => {
    setScrub(null)
    setRun((r) => r + 1)
  }

  const freeze = (ms: number) => {
    setLoop(false)
    setScrub(ms)
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#F5F5F5] text-[#0F172A]">
      <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-black/[0.06]">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#3D9A41]">Dev</span>
          <span className="text-[12px] font-semibold text-black/55">Boot splash preview</span>
        </div>
        <span className="text-[11px] text-black/35">Phase A · the mark draws itself</span>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-[360px] text-center">
          <div className="w-[236px] max-w-[68vw] mx-auto">
            {original ? (
              <img src="/logos/mark.svg" alt="Original LivoraPulse mark" className="block w-full h-auto select-none" draggable={false} />
            ) : (
              <AnimatedMark
                key={`${run}-${scrub ?? 'live'}-${reduced ? 'still' : 'motion'}`}
                freezeMs={scrub ?? undefined}
                reducedMotion={reduced}
              />
            )}
          </div>
          <p className="mt-6 text-[13px] text-black/40 tabular-nums" aria-live="polite">
            {original ? 'Original SVG' : reduced ? 'Reduced motion: static mark' : scrub == null ? 'Playing' : `Paused at ${scrub} ms`}
          </p>
        </div>
      </main>

      <section className="border-t border-black/[0.06] bg-white/70 backdrop-blur px-4 py-4">
        <div className="mx-auto w-full max-w-[560px] space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={replay}
              className="h-9 px-4 rounded-full bg-[#2E7D32] text-white text-[13px] font-semibold active:scale-[0.98] transition-transform"
            >
              Replay
            </button>
            <button
              type="button"
              onClick={() => setLoop((v) => !v)}
              className={`h-9 px-3 rounded-full text-[13px] font-semibold border transition-colors ${
                loop ? 'bg-[#E8F5E9] border-[#3D9A41]/40 text-[#2E7D32]' : 'bg-white border-black/10 text-black/60'
              }`}
              aria-pressed={loop}
            >
              Loop
            </button>
            <label className="flex items-center gap-2 h-9 px-3 rounded-full bg-white border border-black/10 text-[13px] font-semibold text-black/60 cursor-pointer">
              <input
                type="checkbox"
                checked={reduced}
                onChange={(e) => setReduced(e.target.checked)}
                className="w-3.5 h-3.5"
              />
              Reduced motion
            </label>
            <label className="flex items-center gap-2 h-9 px-3 rounded-full bg-white border border-black/10 text-[13px] font-semibold text-black/60 cursor-pointer">
              <input
                type="checkbox"
                checked={original}
                onChange={(e) => setOriginal(e.target.checked)}
                className="w-3.5 h-3.5"
              />
              Original SVG
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-black/35">Scrub</span>
              <span className="text-[11px] tabular-nums text-black/35">{scrub == null ? `${END_MS} ms` : `${scrub} ms`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={END_MS}
              step={10}
              value={scrub ?? END_MS}
              onChange={(e) => { setLoop(false); setScrub(Number(e.target.value)) }}
              className="w-full"
              aria-label="Scrub the mark animation"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {FRAMES.map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => freeze(ms)}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-semibold tabular-nums transition-colors ${
                    scrub === ms ? 'bg-[#3D9A41] text-white' : 'bg-black/[0.05] text-black/50 hover:bg-black/[0.08]'
                  }`}
                >
                  {ms} ms
                </button>
              ))}
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-black/35">
            Slow data, offline and rejected-session switches arrive with the boot machine, once there is a reveal to control.
          </p>
        </div>
      </section>
    </div>
  )
}
