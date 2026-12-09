"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface ToastItem {
  id: number;
  text: string;
}
const Ctx = createContext<(text: string) => void>(() => {});
export const useToast = () => useContext(Ctx);

// Short confirmations. The container is an aria-live region so screen readers announce them.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l.slice(-2), { id, text }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 4000);
  }, []);
  const value = useMemo(() => push, [push]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
        {items.map((t) => (
          <p key={t.id} className="enter pointer-events-auto rounded-md border border-line-strong bg-raised px-4 py-2.5 text-sm">
            {t.text}
          </p>
        ))}
      </div>
    </Ctx.Provider>
  );
}
