"use client";
import { useEffect, useRef, type ReactNode } from "react";
import s from "./ui.module.css";

export function Dialog({ open, onClose, title, description, children, footer }: {
  open: boolean; onClose: () => void; title: string; description?: ReactNode; children: ReactNode; footer: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={s.dialog}
      onClose={onClose}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      aria-labelledby="dialog-title"
    >
      {open && (
        <>
          <div className={s.dialogHeader}>
            <h2 id="dialog-title">{title}</h2>
            {description && <p className="muted small">{description}</p>}
          </div>
          <div className={s.dialogBody}>{children}</div>
          <div className={s.dialogFooter}>{footer}</div>
        </>
      )}
    </dialog>
  );
}
