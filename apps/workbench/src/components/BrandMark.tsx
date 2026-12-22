import { useId } from 'react';
import coreflowLogo from '../assets/coreflow-logo.png';

/**
 * Official CoreFlow brand mark from public/logo-readme.png.
 * On light surfaces it sits inside a crisp obsidian pill so the translucent `{}`
 * braces stay sharp; on dark OLED surfaces it floats natively without a container.
 */
export function CoreFlowMark({ className = 'h-7', onDark = false }: { className?: string; onDark?: boolean }) {
  if (onDark) {
    return (
      <img
        src={coreflowLogo}
        alt=""
        aria-hidden="true"
        className={`${className} w-auto shrink-0 select-none object-contain`}
      />
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#0A0A0C] px-1.5 py-1 ring-1 ring-black/10 shadow-xs"
      aria-hidden="true"
    >
      <img src={coreflowLogo} alt="" className={`${className} w-auto select-none object-contain`} />
    </span>
  );
}

/** Crisp 4-point blueprint sparkle harmonized with CoreFlow Cobalt & Violet. */
export function SparkleStar({ className = 'h-4 w-4' }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`sparkle-pulse ${className}`}>
      <defs>
        <linearGradient id={id} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0088FF" />
          <stop offset="55%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#B000C0" />
        </linearGradient>
      </defs>
      <path
        d="M12 1.5C12.7 7.6 16.4 11.3 22.5 12C16.4 12.7 12.7 16.4 12 22.5C11.3 16.4 7.6 12.7 1.5 12C7.6 11.3 11.3 7.6 12 1.5Z"
        fill={`url(#${id})`}
      />
    </svg>
  );
}
