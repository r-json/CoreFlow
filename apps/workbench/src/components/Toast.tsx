import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SPRING } from '../lib/motion';

export type ToastTone = 'ok' | 'info' | 'bad';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (input: { title: string; description?: string; tone?: ToastTone; durationMs?: number }) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const DEFAULT_DURATION_MS = 3500;
const MAX_VISIBLE_TOASTS = 3;

let nextToastSeq = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef<Map<string, { handle: number; remaining: number; startedAt: number }>>(new Map());

  const dismiss = useCallback((id: string) => {
    const entry = timers.current.get(id);
    if (entry) {
      window.clearTimeout(entry.handle);
      timers.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const startTimer = useCallback((id: string, durationMs: number) => {
    const existing = timers.current.get(id);
    if (existing) window.clearTimeout(existing.handle);
    const startedAt = Date.now();
    const handle = window.setTimeout(() => {
      timers.current.delete(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, durationMs);
    timers.current.set(id, { handle, remaining: durationMs, startedAt });
  }, []);

  const pauseTimer = useCallback((id: string) => {
    const entry = timers.current.get(id);
    if (!entry) return;
    window.clearTimeout(entry.handle);
    const elapsed = Date.now() - entry.startedAt;
    entry.remaining = Math.max(400, entry.remaining - elapsed);
  }, []);

  const resumeTimer = useCallback(
    (id: string) => {
      const entry = timers.current.get(id);
      if (!entry) return;
      startTimer(id, entry.remaining);
    },
    [startTimer],
  );

  const toast = useCallback(
    ({
      title,
      description,
      tone = 'ok',
      durationMs = DEFAULT_DURATION_MS,
    }: {
      title: string;
      description?: string;
      tone?: ToastTone;
      durationMs?: number;
    }) => {
      const id = `cf-toast-${nextToastSeq++}`;
      setItems((prev) => {
        const next = [...prev, { id, title, description, tone }];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
          for (const e of evicted) {
            const t = timers.current.get(e.id);
            if (t) {
              window.clearTimeout(t.handle);
              timers.current.delete(e.id);
            }
          }
          return next.slice(-MAX_VISIBLE_TOASTS);
        }
        return next;
      });
      startTimer(id, durationMs);
    },
    [startTimer],
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      for (const entry of map.values()) {
        window.clearTimeout(entry.handle);
      }
      map.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-full max-w-sm flex-col gap-2"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const Icon = item.tone === 'bad' ? AlertCircle : item.tone === 'info' ? Info : CheckCircle2;
            const iconColor =
              item.tone === 'bad'
                ? 'text-[var(--bad)]'
                : item.tone === 'info'
                  ? 'text-[var(--accent-text)]'
                  : 'text-[var(--ok)]';
            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96, transition: { duration: 0.14 } }}
                transition={SPRING.subtle}
                onMouseEnter={() => pauseTimer(item.id)}
                onMouseLeave={() => resumeTimer(item.id)}
                role="status"
                className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)]/96 px-3.5 py-2.5 text-xs text-[var(--text)] shadow-lg backdrop-blur-md"
              >
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="m-0 font-semibold text-[var(--text)]">{item.title}</p>
                  {item.description ? (
                    <p className="mt-0.5 m-0 text-xs leading-relaxed text-[var(--text-muted)]">{item.description}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

const NOOP_TOAST: ToastContextValue = {
  toast: () => {},
  dismiss: () => {},
};

/** Safe outside ToastProvider in isolated unit tests (falls back to no-op). */
export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? NOOP_TOAST;
}
