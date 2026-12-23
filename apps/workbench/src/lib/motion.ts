import type { Transition, Variants } from 'framer-motion';

/**
 * CoreFlow unified enterprise motion tokens.
 * Modeled after Linear, Stripe, Vercel (Geist), Raycast, Clerk, and Supabase:
 * crisp durations, zero rubbery overshoot, GPU-composited transforms only.
 */
export const DURATION = {
  micro: 0.12,
  fast: 0.18,
  base: 0.24,
  slow: 0.32,
} as const;

export const EASE = {
  outExpo: [0.16, 1, 0.3, 1] as const,
  inOut: [0.4, 0, 0.2, 1] as const,
};

export const SPRING = {
  snappy: {
    type: 'spring' as const,
    stiffness: 520,
    damping: 38,
    mass: 0.7,
  },
  subtle: {
    type: 'spring' as const,
    stiffness: 420,
    damping: 34,
    mass: 0.8,
  },
};

export const TRANSITION_FAST: Transition = {
  duration: DURATION.fast,
  ease: EASE.outExpo,
};

export const TRANSITION_BASE: Transition = {
  duration: DURATION.base,
  ease: EASE.outExpo,
};

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.15,
} as const;

export const MODAL_BACKDROP_VARIANTS: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.15, ease: EASE.outExpo } },
  exit: { opacity: 0, transition: { duration: 0.12, ease: EASE.inOut } },
};

export const MODAL_CARD_VARIANTS: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: 6 },
  visible: { opacity: 1, scale: 1, y: 0, transition: SPRING.subtle },
  exit: { opacity: 0, scale: 0.98, y: 4, transition: { duration: 0.12, ease: EASE.inOut } },
};

export const POPOVER_VARIANTS: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: -2 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.14, ease: EASE.outExpo } },
  exit: { opacity: 0, scale: 0.97, y: -2, transition: { duration: 0.1, ease: EASE.inOut } },
};

/** Directional horizontal step slide for multi-step dialogs (OnboardingTour). */
export const STEP_SLIDE_VARIANTS: Variants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 18 : -18,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: { duration: DURATION.fast, ease: EASE.outExpo },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -18 : 18,
    transition: { duration: DURATION.micro, ease: EASE.inOut },
  }),
};

/** Restrained horizontal micro-shake strictly for failing cryptographic verification steps. */
export const FAIL_MICRO_SHAKE = {
  x: [0, -3, 3, -2, 0],
  transition: { duration: 0.18, ease: 'easeInOut' as const },
};

export const PAGE_REVEAL = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.15, ease: EASE.outExpo },
};
