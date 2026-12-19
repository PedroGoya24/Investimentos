import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import s from "./ui.module.css";

type Tone = "neutral" | "positive" | "negative" | "warning" | "info" | "accent";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Button({
  variant = "secondary",
  size,
  loading,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm"; loading?: boolean }) {
  return (
    <button className={cx(s.btn, s[variant], size && s[size], className)} disabled={loading || rest.disabled} {...rest}>
      {loading && <span className={s.spinner} aria-hidden />}
      {children}
    </button>
  );
}

export function Card({ title, subtitle, action, children, flush, className, id }: {
  title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; flush?: boolean; className?: string; id?: string;
}) {
  return (
    <section className={cx(s.card, className)} id={id}>
      {(title || action) && (
        <header className={s.cardHeader}>
          <div className={s.cardTitle}>
            {title && <h2>{title}</h2>}
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={flush ? s.cardFlush : s.cardBody}>{children}</div>
    </section>
  );
}

export function Badge({ tone = "neutral", children, dot }: { tone?: Tone; children: ReactNode; dot?: string }) {
  return (
    <span className={cx(s.badge, s[tone])}>
      {dot && <span className={s.dot} style={{ background: dot }} />}
      {children}
    </span>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className={s.stat}>
      <span className={s.statLabel}>{label}</span>
      <span className={cx(s.statValue, "num")}>{value}</span>
      {hint && <span className={s.statHint}>{hint}</span>}
    </div>
  );
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <span className={s.error} role="alert">{error}</span> : hint ? <span className={s.hint}>{hint}</span> : null}
    </div>
  );
}

export function Input({ large, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { large?: boolean }) {
  return <input className={cx(s.input, large && s.inputLg, className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(s.select, className)} {...rest}>{children}</select>;
}

/** Barra de alocação: preenchimento = atual, faixa clara = após o aporte, traço = meta. Escala: 0 a `max`. */
export function AllocationBar({ current, target, after, color, max = 1, label }: {
  current: number; target: number; after?: number; color: string; max?: number; label: string;
}) {
  const w = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <div className={s.alloc} role="img" aria-label={label}>
      {after !== undefined && after > current && (
        <div className={s.allocAfter} style={{ left: 0, width: w(after), background: color }} />
      )}
      <div className={s.allocFill} style={{ width: w(current), background: color }} />
      <div className={s.allocTarget} style={{ left: `calc(${w(target)} - 1px)` }} />
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={s.empty}>
      <h3>{title}</h3>
      {children && <div className="small">{children}</div>}
    </div>
  );
}

/** Tabela. Com `stack`, vira lista de cartões no celular: marque as células com data-label, data-full e data-actions. */
export function Table({ children, stack = true }: { children: ReactNode; stack?: boolean }) {
  return <div className={s.tableWrap}><table className={cx(s.table, stack && s.stack)}>{children}</table></div>;
}

export function Banner({ tone = "info", children }: { tone?: Tone; children: ReactNode }) {
  return <div className={cx(s.banner, s[tone])}>{children}</div>;
}

export const tableCls = s;
