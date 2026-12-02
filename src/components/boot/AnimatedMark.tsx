import { useEffect, useId, useRef, type CSSProperties } from 'react'
import clsx from 'clsx'

/**
 * The LivoraPulse mark, inlined so it can draw itself.
 *
 * `public/logos/mark.svg` holds these two figures plus the "LivoraPulse"
 * wordmark. The wordmark groups sit below the 320 280 860 640 viewBox, so they
 * are not part of the visible mark; the two filled paths below are.
 *
 * Drawing notes:
 * - `pathLength="1"` lets every path use the same 0 → 1 dash animation,
 *   whatever its real length in the 860-unit-wide viewBox is.
 * - Each path is stroked in its own fill colour, then the fill fades in as the
 *   stroke fades out, so the mark settles into the normal flat logo.
 */

const MARK_PATHS = [
  {
    key: 'green',
    fill: '#00BF63',
    d: 'M 1161.375 635.019531 C 1161.375 609.21875 1139.394531 589.152344 1112.640625 589.152344 C 1085.882812 589.152344 1063.90625 610.171875 1063.90625 635.019531 C 1063.90625 652.21875 1073.460938 667.507812 1088.75 675.152344 C 1062.949219 700.953125 1038.105469 728.664062 1027.59375 762.109375 C 1028.546875 716.242188 1010.394531 678.019531 967.390625 647.441406 C 964.523438 603.484375 935.859375 567.171875 879.480469 533.726562 L 861.324219 526.082031 C 889.992188 487.859375 906.234375 532.773438 924.390625 527.996094 L 957.835938 501.238281 C 961.660156 498.371094 962.613281 498.371094 968.347656 498.371094 C 979.8125 498.371094 978.859375 499.328125 982.679688 489.773438 L 1006.570312 427.660156 C 1009.4375 420.015625 1010.394531 420.015625 1017.082031 415.238281 C 1026.636719 409.503906 1027.59375 406.636719 1024.726562 400.902344 C 1010.394531 377.015625 1000.835938 353.125 975.992188 336.878906 C 913.878906 298.65625 859.414062 327.324219 846.988281 385.613281 C 835.523438 437.214844 808.765625 462.058594 725.632812 483.082031 C 672.121094 490.726562 586.117188 528.949219 610.964844 693.308594 C 587.074219 770.710938 627.207031 771.664062 622.429688 815.621094 C 622.429688 870.089844 629.121094 878.691406 668.296875 913.089844 C 683.585938 912.132812 703.652344 909.269531 717.03125 904.488281 C 703.652344 877.734375 697.921875 835.6875 680.71875 805.109375 C 668.296875 784.085938 667.34375 786.953125 673.074219 763.066406 C 680.71875 731.53125 689.320312 696.175781 695.054688 638.839844 C 700.789062 667.507812 691.230469 709.554688 684.542969 750.644531 C 680.71875 777.398438 683.585938 783.132812 693.144531 807.976562 C 710.34375 850.976562 708.433594 881.554688 724.675781 901.625 C 728.5 899.710938 732.320312 897.800781 736.144531 895.890625 C 747.609375 890.15625 759.078125 882.511719 769.589844 875.824219 C 782.964844 867.222656 795.390625 858.621094 809.722656 850.976562 C 830.746094 839.511719 851.769531 829.957031 873.746094 823.265625 C 885.214844 804.15625 871.835938 772.621094 874.703125 746.820312 C 877.566406 721.019531 889.992188 726.753906 905.28125 683.753906 C 906.234375 771.664062 967.390625 807.023438 1009.4375 825.175781 C 1033.328125 836.644531 1045.75 835.6875 1056.261719 813.710938 L 1125.0625 681.839844 C 1145.128906 674.195312 1161.375 656.042969 1161.375 635.019531 Z M 1112.640625 625.464844 C 1118.371094 625.464844 1122.195312 629.285156 1122.195312 635.019531 C 1122.195312 639.796875 1117.417969 644.574219 1112.640625 644.574219 C 1106.90625 644.574219 1103.082031 640.753906 1103.082031 635.019531 C 1103.082031 630.242188 1106.90625 625.464844 1112.640625 625.464844 Z M 1112.640625 625.464844 ',
  },
  {
    key: 'grey',
    fill: '#A6A6A6',
    d: 'M 684.542969 309.167969 C 659.699219 283.367188 627.207031 278.589844 596.628906 326.367188 C 530.695312 319.679688 497.25 339.746094 485.785156 375.101562 C 473.359375 413.324219 513.496094 446.769531 494.382812 478.304688 C 511.585938 488.816406 522.09375 501.238281 529.738281 514.617188 C 540.25 532.773438 563.183594 510.792969 573.695312 504.105469 C 579.429688 527.039062 577.519531 547.105469 550.761719 560.484375 C 487.695312 575.773438 466.671875 613.996094 486.738281 675.152344 C 458.070312 708.597656 455.207031 748.730469 460.9375 791.734375 C 451.382812 767.84375 435.136719 744.910156 412.203125 721.976562 C 419.847656 714.332031 424.628906 704.777344 424.628906 693.308594 C 424.628906 671.332031 405.515625 653.175781 382.582031 653.175781 C 359.648438 653.175781 338.625 671.332031 338.625 693.308594 C 338.625 715.285156 357.738281 733.441406 380.671875 733.441406 C 381.625 733.441406 382.582031 733.441406 382.582031 733.441406 L 449.472656 830.910156 C 464.761719 849.066406 474.316406 843.332031 489.605469 822.3125 C 516.363281 785.042969 527.828125 743 524.007812 696.175781 C 554.585938 743 570.828125 832.820312 565.097656 897.800781 C 572.742188 899.710938 581.339844 901.625 589.941406 903.535156 C 607.140625 907.355469 625.296875 910.222656 643.453125 911.179688 C 611.917969 881.554688 606.1875 865.3125 606.1875 814.667969 L 606.1875 812.753906 C 607.140625 803.199219 606.1875 796.511719 601.40625 787.910156 C 595.675781 775.488281 590.898438 765.933594 588.03125 752.554688 C 584.207031 732.488281 588.03125 711.464844 593.761719 692.351562 C 585.164062 635.019531 587.074219 568.128906 625.296875 520.351562 C 629.121094 515.570312 632.941406 510.792969 637.71875 506.972656 C 643.453125 500.28125 651.097656 493.59375 658.742188 487.859375 C 619.5625 460.148438 689.320312 405.679688 623.386719 347.390625 C 677.855469 337.835938 653.964844 445.816406 734.234375 435.304688 C 676.898438 396.125 718.941406 344.523438 684.542969 309.167969 Z M 373.027344 693.308594 C 373.027344 688.53125 376.847656 685.664062 381.625 685.664062 C 386.402344 685.664062 390.226562 689.484375 390.226562 693.308594 C 390.226562 698.085938 386.402344 700.953125 381.625 700.953125 C 375.894531 701.910156 373.027344 698.085938 373.027344 693.308594 Z M 373.027344 693.308594 ',
  },
] as const

// Phase A runs for about 1.6s. The second figure starts a beat after the first
// so the pair reads as one drawing rather than two shapes appearing together.
const TIMING = {
  drawMs: 1080,
  fillMs: 420,
  strokeOutMs: 300,
  green: { drawAt: 0, fillAt: 820, strokeOutAt: 1020 },
  grey: { drawAt: 140, fillAt: 960, strokeOutAt: 1160 },
} as const

type Props = {
  className?: string
  /** Freeze the drawing at this moment (ms). Used by the dev preview scrubber. */
  freezeMs?: number
  /** Skip the drawing: the filled mark with a short, quiet fade. */
  reducedMotion?: boolean
}

export default function AnimatedMark({ className, freezeMs, reducedMotion = false }: Props) {
  const rawId = useId()
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '')
  const frameClip = `lp-mark-frame-${id}`
  const paused = freezeMs != null
  const svgRef = useRef<SVGSVGElement | null>(null)

  // Freezing a CSS animation with negative delays is fragile: the animation
  // can resolve straight to its end state before it is ever painted. Instead,
  // start paused and move the running animations to the requested moment, so
  // every frame is exactly the frame the real splash would show.
  useEffect(() => {
    if (freezeMs == null) return
    const svg = svgRef.current
    if (!svg || typeof svg.getAnimations !== 'function') return
    for (const animation of svg.getAnimations({ subtree: true })) {
      animation.currentTime = freezeMs
      animation.pause()
    }
  }, [freezeMs, reducedMotion])

  return (
    <svg
      ref={svgRef}
      viewBox="320 280 860 640"
      className={clsx(
        'lp-mark block h-auto w-full select-none',
        reducedMotion ? 'lp-mark-static' : 'lp-mark-drawing',
        className,
      )}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={frameClip}>
          <rect x="320" y="280" width="860" height="640" />
        </clipPath>
      </defs>

      {/*
        The source SVG also clips the green figure to a rect that matches its
        exact bounding box (603 319 559 594). That clip is redundant for the
        flat fill, but it would shave the outer half of a 7-unit stroke along
        every edge the figure touches. The frame clip below is enough; the
        fill is identical to the original mark.
      */}
      <g clipPath={`url(#${frameClip})`}>
        {MARK_PATHS.map((path) => {
          const timing = TIMING[path.key]
          const style = {
            '--lp-draw-delay': `${timing.drawAt}ms`,
            '--lp-fill-delay': `${timing.fillAt}ms`,
            '--lp-stroke-delay': `${timing.strokeOutAt}ms`,
            '--lp-draw-duration': `${TIMING.drawMs}ms`,
            '--lp-fill-duration': `${TIMING.fillMs}ms`,
            '--lp-stroke-duration': `${TIMING.strokeOutMs}ms`,
            ...(paused ? { animationPlayState: 'paused' as const } : null),
          } as CSSProperties

          return (
            <path
              key={path.key}
              className="lp-mark-path"
              d={path.d}
              fill={path.fill}
              stroke={path.fill}
              strokeWidth={7}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              style={style}
            />
          )
        })}
      </g>
    </svg>
  )
}
