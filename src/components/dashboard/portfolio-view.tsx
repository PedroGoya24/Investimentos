"use client";
import { useState } from "react";
import { CLASS_LABEL, EQUITY_CLASSES } from "@/domain/layout";
import { sum } from "@/domain/math";
import type { PortfolioSnapshot } from "@/domain/types";
import { money, pct, qty, signedMoney } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Table } from "@/components/ui";
import { TradeDialog, type TradeDefaults } from "./operation-dialogs";
import { CLASS_COLOR } from "./shared";
import s from "./dashboard.module.css";

export function PortfolioView({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const [trade, setTrade] = useState<TradeDefaults | null>(null);
  const classes = EQUITY_CLASSES.filter((c) => snapshot.positions.some((p) => p.classKey === c));

  return (
    <div className={s.grid}>
      <div className={s.sectionHead}>
        <p className="muted small">Quantidades e preço médio calculados a partir dos lançamentos da aba <em>renda variável</em>. Cotações da aba <em>alocação</em>.</p>
        <div className={s.rowActions}>
          <Button variant="primary" onClick={() => setTrade({ mode: "compra" })}>Lançar compra</Button>
        </div>
      </div>
      {classes.length === 0 && <Card><EmptyState title="Sem posições de renda variável">Lance a primeira compra para começar.</EmptyState></Card>}
      {classes.map((classKey) => {
        const rows = snapshot.positions.filter((p) => p.classKey === classKey).sort((a, b) => b.value - a.value);
        const total = sum(rows.map((r) => r.value));
        const cost = sum(rows.map((r) => r.cost));
        return (
          <Card key={classKey} title={<span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><span className={s.swatch} style={{ background: CLASS_COLOR[classKey] }} />{CLASS_LABEL[classKey]}</span>}
            subtitle={<span>{money(total)} · resultado {signedMoney(total - cost)} ({pct(cost ? (total - cost) / cost : 0)})</span>} flush>
            <Table>
              <thead>
                <tr><th>Papel</th><th className="r">Qtd</th><th className="r">PM</th><th className="r">Cotação</th><th className="r">Valor</th><th className="r">Resultado</th><th className="r">Na classe</th><th className="r">Meta</th><th /></tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const result = p.value - p.cost;
                  const share = total ? p.value / total : 0;
                  return (
                    <tr key={p.ticker}>
                      <td><strong>{p.ticker}</strong>{p.targetWeight === null && <> <Badge tone="warning">fora da recomendação</Badge></>}</td>
                      <td className="r num">{qty(p.quantity)}</td>
                      <td className="r num">{money(p.averagePrice)}</td>
                      <td className="r num">{p.price === null ? <Badge tone="warning">sem cotação</Badge> : money(p.price)}</td>
                      <td className="r num">{money(p.value)}</td>
                      <td className={`r num ${result >= 0 ? s.pos : s.neg}`}>{signedMoney(result)}</td>
                      <td className="r num">{pct(share)}</td>
                      <td className="r num">{p.targetWeight === null ? "—" : pct(p.targetWeight)}</td>
                      <td>
                        <div className={s.rowActions}>
                          <Button size="sm" variant="ghost" onClick={() => setTrade({ mode: "compra", classKey, ticker: p.ticker, unitPrice: p.price })}>Comprar</Button>
                          <Button size="sm" variant="ghost" onClick={() => setTrade({ mode: "venda", classKey, ticker: p.ticker, unitPrice: p.price })}>Vender</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </Card>
        );
      })}
      <TradeDialog snapshot={snapshot} defaults={trade} onClose={() => setTrade(null)} />
    </div>
  );
}
