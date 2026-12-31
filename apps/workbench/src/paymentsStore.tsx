import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadPayments, type Payment } from './lib/payments';

const STORAGE_KEY = 'coreflow-practice-payments-v1';

interface Store {
  payments: Payment[];
  add: (payment: Payment) => void;
  replace: (payment: Payment) => void;
  clear: () => void;
}

const StoreContext = createContext<Store | null>(null);

/** Practice payments live in this browser only. */
export function PaymentsProvider({ children }: { children: ReactNode }) {
  const [payments, setPayments] = useState<Payment[]>(() => {
    try {
      return loadPayments(localStorage.getItem(STORAGE_KEY));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payments));
    } catch {
      // Storage can be blocked or full; the page still works until it is closed.
    }
  }, [payments]);

  const value = useMemo<Store>(
    () => ({
      payments,
      add: (payment) => setPayments((all) => [payment, ...all]),
      replace: (payment) => setPayments((all) => all.map((p) => (p.id === payment.id ? payment : p))),
      clear: () => setPayments([]),
    }),
    [payments],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function usePayments(): Store {
  const value = useContext(StoreContext);
  if (!value) throw new Error('usePayments must be used inside PaymentsProvider');
  return value;
}
