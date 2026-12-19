"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import s from "./dashboard.module.css";

export interface NavTab { id: string; label: string; errors: number; warnings: number }

/** Abas com rolagem horizontal no celular: a aba ativa sempre fica visível. */
export function NavTabs({ tabs, active }: { tabs: NavTab[]; active: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [active]);
  return (
    <nav className={s.nav} aria-label="Seções">
      {tabs.map((t) => (
        <Link
          key={t.id}
          ref={t.id === active ? ref : undefined}
          href={`/?tab=${t.id}`}
          className={`${s.navLink} ${t.id === active ? s.navActive : ""}`}
          aria-current={t.id === active ? "page" : undefined}
        >
          {t.label}
          {t.errors > 0 ? <span className={s.count}>{t.errors}</span> : t.warnings > 0 ? <span className={`${s.count} ${s.countWarn}`}>{t.warnings}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
