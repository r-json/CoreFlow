import { type CSSProperties } from 'react';
import { LEFT_BRACE, MARK_BLUE, MARK_PINK, MARK_VIEWBOX, RIGHT_BRACE, RING, STROKE_WIDTH, STROKES } from '../lib/logo';

/** The CoreFlow mark. With `draw`, the loops trace themselves and the braces close around the ring. */
export function CoreFlowMark({ className = 'h-6', draw = false }: { className?: string; draw?: boolean }) {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      aria-hidden="true"
      className={`${className} w-auto shrink-0 ${draw ? 'mark-draw' : ''}`}
    >
      <path d={LEFT_BRACE} fill={MARK_BLUE} className="mark-brace-left" />
      <path d={RIGHT_BRACE} fill={MARK_BLUE} className="mark-brace-right" />
      <g fill="none" stroke={MARK_BLUE} strokeWidth={STROKE_WIDTH} strokeLinecap="round">
        {STROKES.map((d, i) => (
          <path key={d} d={d} pathLength={1} className="mark-loop" style={{ '--i': i } as CSSProperties} />
        ))}
      </g>
      <circle
        cx={RING.cx}
        cy={RING.cy}
        r={RING.r}
        fill="none"
        stroke={MARK_PINK}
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

/** Four-point sparkle for blueprint corners, in the ring's pink. */
export function Sparkle({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`sparkle h-4 w-4 ${className}`}>
      <path
        fill={MARK_PINK}
        d="M12 0c.7 7.4 4.6 11.3 12 12-7.4.7-11.3 4.6-12 12-.7-7.4-4.6-11.3-12-12C7.4 11.3 11.3 7.4 12 0Z"
      />
    </svg>
  );
}
