# CoreFlow — Enterprise UX & Motion Craft Specification

> **Design Engineering Benchmark** for `coreflow.asia` (`apps/workbench/`). Synthesizes interaction design and functional motion principles from tier-1 enterprise developer tools while maintaining zero bloat, zero CLS, strict `prefers-reduced-motion` support, and zero offline regressions on `/#/evidence`.

---

## 1. Enterprise Benchmark Synthesis

| Enterprise Benchmark | Core Craft Principle | Concrete Implementation in CoreFlow |
|---|---|---|
| **Linear** | Sub-`200ms` snappy responsiveness, shared-element `layoutId` indicators, keyboard-first `⌘K` command bar, hairline `1px` chrome | Sliding `layoutId` active indicators across Workbench nav tabs, `Compose` mode/output tabs, and Hero pattern pills; global `⌘K` / `Ctrl+K` `CommandPalette` with fuzzy filtering, arrow-key active row highlight, and instant execution. |
| **Stripe (Docs & Dashboard)** | Synchronized live cryptographic/API sandboxes, sequential status pipelines, `tabular-nums`, calm surface hierarchy | Fast `35ms`-staggered 5-step verification pipeline cascade in `Compose` & `Verify`, targeted `180ms` horizontal micro-shake (`3px`) strictly on the failing step, and `450ms` byte-change pulse on ONLY the mutated 256-byte preimage fields in `preimage.tsx` / `Inspect`. |
| **Vercel (Geist Design System)** | Precision easing (`cubic-bezier(0.16, 1, 0.3, 1)`), dimension-matched `0 CLS` skeletons, restrained toast notifications, modal scale-from-`0.97` | Centralized `apps/workbench/src/lib/motion.ts` tokens + CSS variables, exact-height skeleton cards during session hydration in `Workspace` & `Account`, bottom-right `aria-live="polite"` `Toast` stack, and zero-jitter `CopyButton` width locking. |
| **Raycast** | Zero-latency keyboard discovery, crisp `<kbd>` keycap affordances, instant copy & navigation actions | `⌘K` trigger badge in `LandingNavbar` & `WorkbenchChrome`, grouped palette sections (Navigate, Load Pattern, Quick Actions), focus restoration on `Esc`. |
| **Clerk** | Calm, trustworthy authentication modal choreography with zero abrupt jumps | Native `<dialog>` with a `0.97 → 1` entrance (`.wb-dialog`) in `SignInModal` and `OnboardingTour`. The browser keeps the keyboard inside and returns it to the button that opened the dialog. |
| **Supabase** | Progressive disclosure between beginner defaults and byte-level depth; GPU-composited checklist progress | Smooth Guided/Pro toggle in `Compose`, plain "Step 2 of 5" and "2 of 6 done" counts in `OnboardingTour` and `OnboardingChecklist`. |

### First screen and navigation

- **The first screen is the toolkit.** `ClaimDemo` signs a real claim in the page and lets a visitor try to fool the contract. The scholarship app comes after it, as an example. The demo says which part is imitated: the contract's memory of used claims.
- **Every page has one place in the sidebar** on screens 1024px and wider. Narrower screens keep the five tabs, with the developer tools in a row on top.
- **One quiet highlight.** The current page has a soft blue background, so the blue buttons stay the strongest thing on the page.
- **An empty page offers the example.** Programs, Confirm and Report each say what will appear there and are one click from a filled page.
- **Less motion means no transitions at all.** A very short duration made inherited colours change one element at a time, which left dark-theme text unreadable for a moment.

---

## 2. Unified Motion Token Reference (`apps/workbench/src/lib/motion.ts`)

| Token | Value | Use Case |
|---|---|---|
| `DURATION.micro` | `0.12s` (`120ms`) | Icon morph (`Copy` → `Check`), press tactile feedback (`scale: 0.985`), hover transitions |
| `DURATION.fast` | `0.18s` (`180ms`) | `HelpTip` popover, tab content cross-fade, toast enter/exit, failure micro-shake |
| `DURATION.base` | `0.24s` (`240ms`) | Dialogs (`SignInModal`, `OnboardingTour`, `CommandPalette`), pipeline cascade, collapsible panels |
| `DURATION.slow` | `0.32s` (`320ms`) | Calm landing section viewport reveals (`y: 10 → 0` max) |
| `EASE.outExpo` | `[0.16, 1, 0.3, 1]` | All entrances, popovers, route fade-rise |
| `EASE.inOut` | `[0.4, 0, 0.2, 1]` | In-place state changes and exits |
| `SPRING.snappy` | `{ stiffness: 520, damping: 38, mass: 0.7 }` | Shared-element `layoutId` active tabs, segmented controls, checkmark reveals |
| `SPRING.subtle` | `{ stiffness: 420, damping: 34, mass: 0.8 }` | Modals (`scale: 0.97 → 1`) and toast entrances |

---

## 3. Explicitly Forbidden Anti-Patterns

1. **No Sluggish Bounces or Theatrical Swoops:** No `500ms+` springs, no `translateY(60px)` entrances, no rubbery overshoot.
2. **No Layout-Thrashing Animations:** Animate only GPU-composited `transform`, `opacity`, and `clip-path`. Progress bars animate `scaleX` (`origin-left`), never `width`.
3. **No Blocking or Width-Jittering Feedback:** Buttons remain interruptible at all times; `CopyButton` preserves width when switching between label and `"Copied"`.
4. **No Scroll-Jacking or Distracting Ambient Loops:** No floating orbs, parallax hijacking, or perpetual pulsing animations near hex/code views.
5. **No Reduced-Motion Violations:** `<MotionConfig reducedMotion="user">` + `@media (prefers-reduced-motion: reduce)` collapse transforms to `0px` and disable skeleton shimmer immediately.
6. **No Heavy Dependencies:** Zero GSAP, Lottie, or Three.js; built strictly on existing `framer-motion` + Tailwind v4 CSS.
