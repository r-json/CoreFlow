import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadPrograms, type Program } from './lib/programs';

const STORAGE_KEY = 'coreflow-practice-programs-v1';

interface Store {
  programs: Program[];
  add: (program: Program) => void;
  replace: (program: Program) => void;
  clear: () => void;
}

const StoreContext = createContext<Store | null>(null);

/** Practice programs live in this browser only. */
export function ProgramsProvider({ children }: { children: ReactNode }) {
  const [programs, setPrograms] = useState<Program[]>(() => {
    try {
      return loadPrograms(localStorage.getItem(STORAGE_KEY));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(programs));
    } catch {
      // Storage can be blocked or full; the page still works until it is closed.
    }
  }, [programs]);

  const value = useMemo<Store>(
    () => ({
      programs,
      add: (program) => setPrograms((all) => [program, ...all]),
      replace: (program) => setPrograms((all) => all.map((p) => (p.id === program.id ? program : p))),
      clear: () => setPrograms([]),
    }),
    [programs],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function usePrograms(): Store {
  const value = useContext(StoreContext);
  if (!value) throw new Error('usePrograms must be used inside ProgramsProvider');
  return value;
}
