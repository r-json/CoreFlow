import type { SVGProps } from 'react';

export function CoreFlowMark({ className = 'h-7 w-7', ...rest }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className} {...rest}>
      <rect width="32" height="32" rx="8" fill="#0A0A0A" />
      <rect
        x="0.75"
        y="0.75"
        width="30.5"
        height="30.5"
        rx="7.25"
        stroke="#FFFFFF"
        strokeOpacity="0.14"
        strokeWidth="1.5"
      />
      <path d="M9 11H23M9 16H17.5M9 21H23" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="22.5" cy="16" r="2.75" fill="#FA5D19" />
    </svg>
  );
}

/** Crisp 4-point Firecrawl-style star sparkle resting on blueprint grid intersections. */
export function SparkleStar({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`sparkle-pulse ${className}`}>
      <path
        d="M12 1.5C12.7 7.6 16.4 11.3 22.5 12C16.4 12.7 12.7 16.4 12 22.5C11.3 16.4 7.6 12.7 1.5 12C7.6 11.3 11.3 7.6 12 1.5Z"
        fill="#FA5D19"
      />
    </svg>
  );
}
