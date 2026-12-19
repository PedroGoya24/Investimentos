"use client";
import { useState } from "react";
import { CLASS_LABEL, EQUITY_CLASSES } from "@/domain/layout";
import type { EquityClass, PortfolioSnapshot } from "@/domain/types";
import { money, pct, qty } from "@/lib/format";
import { Badge, Banner, Button, Card, Table } from "@/components/ui";
import { ActionBadge, RecommendationDialog } from "./operation-dialogs";
import { InitTabsButton } from "./health-view";
import { CLASS_COLOR } from "./shared";
import s from "./dashboard.module.css";

export function RecommendationsView({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const [edit, setEdit] = useState<{ ticker?: string; classKey?: EquityClass } | null>(null);
  const classes = EQUITY_CLASSES.filter((c) => snapshot.recommended.some((r) => r.classKey === c));
  return (
    <div className={s.grid}>
      <p className="muted small">
        Pesos por papel vêm da aba <em>recomendações</em> (atualize lá a cada relatório). Preço-teto e ação ficam na aba <em>app_recomendacoes</em>, editável aqui.
      </p>
      {!snapshot.appTabs.recommendations && (
        <Banner tone="warning">
          <div style={{ display: "grid", gap: 8 }}>
            <span>A aba <strong>app_recomendacoes</strong> ainda não existe. Sem ela, papéis recomendados que você ainda não tem ficam sem cotação e sem preço-teto.</span>
            <div><InitTabsButton /></div>
          </div>
        </Banner>
      )}
      {classes.map((classKey) => (
        <Card key={classKey} title={<span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><span className={s.swatch} style={{ background: CLASS_COLOR[classKey] }} />{CLASS_LABEL[classKey]}</span>} flush>
          <Table>
            <thead><tr><th>Papel</th><th className="r">Peso</th><th className="r">Cotação</th><th className="r">Teto</th><th>Ação</th><th className="r">Em carteira</th><th /></tr></thead>
            <tbody>
              {snapshot.recommended.filter((r) => r.classKey === classKey).map((r) => {
                const meta = snapshot.meta.find((m) => m.ticker === r.ticker);
                const pos = snapshot.positions.find((p) => p.ticker === r.ticker);
                const price = pos?.price ?? meta?.price ?? null;
                const aboveCeiling = Boolean(meta?.ceilingPrice && price && price > meta.ceilingPrice);
                return (
                  <tr key={r.ticker}>
                    <td data-full><strong>{r.ticker}</strong></td>
                    <td className="r num" data-label="Peso">{pct(r.weight)}</td>
                    <td className="r num" data-label="Cotação">{price === null ? <Badge tone="warning">sem cotação</Badge> : money(price)}</td>
                    <td className="r num" data-label="Teto">{meta?.ceilingPrice ? <>{money(meta.ceilingPrice)} {aboveCeiling && <Badge tone="negative">acima</Badge>}</> : <span className="muted">—</span>}</td>
                    <td data-label="Ação">{meta ? <ActionBadge action={meta.action} /> : <span className="muted small">comprar</span>}</td>
                    <td className="r num" data-label="Em carteira">{pos ? qty(pos.quantity) : <span className="muted">—</span>}</td>
                    <td className="r" data-actions><Button size="sm" variant="secondary" onClick={() => setEdit({ ticker: r.ticker, classKey })} disabled={!snapshot.appTabs.recommendations}>Editar</Button></td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      ))}
      <RecommendationDialog snapshot={snapshot} defaults={edit} onClose={() => setEdit(null)} />
    </div>
  );
}
