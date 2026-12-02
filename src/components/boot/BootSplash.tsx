import { useCallback, useEffect, useState } from 'react'
import clsx from 'clsx'

import { runBoot, type BootLoadResult, type BootSnapshot } from '../../boot/bootMachine'
import AnimatedMark from './AnimatedMark'

/**
 * The boot splash: the mark draws itself (0–1.6s), then the pulse line, dots,
 * ring and wordmark settle in (1.6–2.2s). It stays there, quietly breathing,
 * until the first load is done and the minimum hold has passed, then fades
 * away to reveal the already-populated app.
 *
 * It is mounted above the app in main.tsx, not as a route, so it survives the
 * first navigation and never sits in front of a public page.
 */

type Props = {
  load: () => Promise<BootLoadResult>
  onDone?: () => void
  /** Dev preview override; otherwise the system preference is used. */
  reducedMotion?: boolean
  /** Preview mode: fill the parent instead of the viewport. */
  inline?: boolean
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function BootSplash({ load, onDone, reducedMotion, inline = false }: Props) {
  const [snapshot, setSnapshot] = useState<BootSnapshot>({ phase: 'drawing', slow: false })
  const [reduced] = useState(() => reducedMotion ?? prefersReducedMotion())
  const handleDone = useCallback(() => onDone?.(), [onDone])

  useEffect(
    () => runBoot({ load, reducedMotion: reduced, onChange: setSnapshot, onDone: handleDone }),
    [load, reduced, handleDone],
  )

  return (
    <div
      className={clsx(
        'lp-boot flex items-center justify-center bg-[#F5F5F5] text-[#111827]',
        inline ? 'absolute inset-0' : 'fixed inset-0 z-[200]',
        snapshot.phase === 'fading' && 'lp-boot-leave',
      )}
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">{snapshot.slow ? 'Still getting things ready' : 'Getting your day ready'}</span>

      <div
        className={clsx(
          'lp-boot-stage',
          snapshot.phase === 'waiting' && 'lp-boot-waiting',
          reduced && 'lp-boot-reduced',
        )}
      >
        <div className="lp-boot-markwrap" aria-hidden="true">
          <span className="lp-boot-ring" />
          <div className="lp-boot-mark">
            <AnimatedMark reducedMotion={reduced} />
          </div>
        </div>

        <div className="lp-boot-rail" aria-hidden="true">
          <span className="lp-boot-rail-line" />
          <span className="lp-boot-dot lp-boot-dot-1" />
          <span className="lp-boot-dot lp-boot-dot-2" />
          <span className="lp-boot-dot lp-boot-dot-3" />
        </div>

        <div className="lp-boot-word" aria-hidden="true">
          Livora<span>Pulse</span>
        </div>

        <p className="lp-boot-hint" aria-hidden="true">
          {snapshot.slow ? 'Still getting things ready…' : 'Getting your day ready'}
        </p>
      </div>
    </div>
  )
}
