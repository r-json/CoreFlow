import { useId, type CSSProperties } from 'react';
import {
  BRACE_COLOR,
  LEFT_BRACE,
  LOWER_HALF,
  MARK_VIEWBOX,
  RIGHT_BRACE,
  RING,
  RING_GRADIENT,
  STROKE_WIDTH,
  STROKES,
  UPPER_HALF,
} from '../lib/logo';

/** The CoreFlow mark. With `draw`, the loops trace themselves and the braces close around the ring. */
export function CoreFlowMark({ className = 'h-6', draw = false }: { className?: string; draw?: boolean }) {
  const id = useId();
  const loops = (tint: boolean) => (
    <g fill="none" strokeWidth={STROKE_WIDTH} strokeLinecap="round">
      {STROKES.map((s, i) => (
        <path
          key={s.id}
          d={s.d}
          pathLength={1}
          clipPath={`url(#${id}${s.id.startsWith('t') ? 'upper' : 'lower'})`}
          className="mark-loop"
          style={{ '--i': i } as CSSProperties}
          stroke={`url(#${id}${s.id}${tint ? 't' : ''})`}
        />
      ))}
    </g>
  );
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      aria-hidden="true"
      className={`${className} w-auto shrink-0 ${draw ? 'mark-draw' : ''}`}
    >
      <defs>
        {STROKES.map((s) => (
          <linearGradient key={s.id} id={`${id}${s.id}`} gradientUnits="userSpaceOnUse" {...s.line}>
            <stop stopColor={s.from} />
            <stop offset="1" stopColor={s.to} />
          </linearGradient>
        ))}
        {STROKES.map((s) => (
          <linearGradient key={s.id} id={`${id}${s.id}t`} gradientUnits="userSpaceOnUse" {...s.line}>
            <stop stopColor={s.tintFrom} />
            <stop offset="1" stopColor={s.tintTo} />
          </linearGradient>
        ))}
        <linearGradient id={`${id}ring`} gradientUnits="userSpaceOnUse" {...RING_GRADIENT.line}>
          <stop stopColor={RING_GRADIENT.from} />
          <stop offset="1" stopColor={RING_GRADIENT.to} />
        </linearGradient>
        <clipPath id={`${id}upper`}>
          <path d={UPPER_HALF} />
        </clipPath>
        <clipPath id={`${id}lower`}>
          <path d={LOWER_HALF} />
        </clipPath>
        <clipPath id={`${id}braces`}>
          <path d={LEFT_BRACE + RIGHT_BRACE} />
        </clipPath>
      </defs>
      {loops(false)}
      <path d={LEFT_BRACE} fill={BRACE_COLOR} className="mark-brace-left" />
      <path d={RIGHT_BRACE} fill={BRACE_COLOR} className="mark-brace-right" />
      <g clipPath={`url(#${id}braces)`} className="mark-tint">
        {loops(true)}
      </g>
      <circle
        cx={RING.cx}
        cy={RING.cy}
        r={RING.r}
        fill="#fff"
        stroke={`url(#${id}ring)`}
        strokeWidth={RING.width}
        className="mark-ring"
      />
    </svg>
  );
}

/** Mark and name. With `folded`, the letters fold away one by one and leave the mark. */
export function Wordmark({ folded = false, className = 'h-5' }: { folded?: boolean; className?: string }) {
  return (
    <span className={`wordmark ${folded ? 'is-folded' : ''}`}>
      <CoreFlowMark className={className} />
      <span className="wordmark-name" aria-hidden="true">
        {[...'CoreFlow'].map((c, i) => (
          <span key={i} style={{ '--i': i } as CSSProperties}>
            <span>{c}</span>
          </span>
        ))}
      </span>
      <span className="visually-hidden">CoreFlow</span>
    </span>
  );
}

/** Four-point sparkle for blueprint corners, in the ring's magenta. */
export function Sparkle({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`sparkle h-4 w-4 ${className}`}>
      <path
        fill="#d0009f"
        d="M12 0c.7 7.4 4.6 11.3 12 12-7.4.7-11.3 4.6-12 12-.7-7.4-4.6-11.3-12-12C7.4 11.3 11.3 7.4 12 0Z"
      />
    </svg>
  );
}
