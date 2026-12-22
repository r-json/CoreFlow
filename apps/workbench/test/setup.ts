import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { MotionGlobalConfig } from 'framer-motion';
import { afterEach } from 'vitest';

// test/lib.test.ts runs in plain Node, without a DOM.
const hasDom = typeof window !== 'undefined';

if (hasDom) {
  // Prevent happy-dom's partial Web Animations API from firing async finish callbacks after cleanup.
  MotionGlobalConfig.skipAnimations = true;

  // The app scrolls to the top on navigation; the test DOM does not scroll.
  window.scrollTo = () => {};

  if (!window.matchMedia) {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }

  if (!('IntersectionObserver' in window)) {
    class MockIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
    (window as unknown as { IntersectionObserver: typeof MockIntersectionObserver }).IntersectionObserver =
      MockIntersectionObserver;
  }

  if (!('ResizeObserver' in window)) {
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    (window as unknown as { ResizeObserver: typeof MockResizeObserver }).ResizeObserver = MockResizeObserver;
  }
}

afterEach(() => {
  if (!hasDom) return;
  cleanup();
  window.location.hash = '';
});
