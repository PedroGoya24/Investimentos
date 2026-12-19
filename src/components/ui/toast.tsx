"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import s from "./ui.module.css";

interface Toast { id: number; tone: "ok" | "err"; title: string; detail?: string }
const Ctx = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { ...t, id }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), t.tone === "err" ? 9000 : 5000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className={s.toasts} role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`${s.toast} ${t.tone === "ok" ? s.toastOk : s.toastErr}`}>
            <strong>{t.title}</strong>
            {t.detail && <span className="muted">{t.detail}</span>}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
