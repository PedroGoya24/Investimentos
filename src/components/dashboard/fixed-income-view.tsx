"use client";
import { useState } from "react";
import { CAIXA_LABEL, CAIXA_SHARE, MONTHS_PT } from "@/domain/layout";
import { sum } from "@/domain/math";
import type { CaixaKey, FixedIncomeTitle, PortfolioSnapshot } from "@/domain/types";
import { money, pct, signedMoney } from "@/lib/format";
import { AllocationBar, Badge, Button, Card, EmptyState, Table } from "@/components/ui";
import { FixedIncomeDialog, FixedIncomeValueDialog } from "./operation-dialogs";
import s from "./dashboard.module.css";

export function FixedIncomeView({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const [create, setCreate] = useState<{ caixa: CaixaKey } | null>(null);
  const [update, setUpdate] = useState<FixedIncomeTitle | null>(null);
  const total = sum(snapshot.caixas.flatMap((c) => c.titles.map((t) => t.marketValue)));
  const month = MONTHS_PT[snapshot.currentMonth - 1];

  return (
    <div className={s.grid}>
      <div className={s.sectionHead}>
        <p className="muted small">Valor de mercado = coluna de <strong>{month}</strong> na aba <em>renda fixa e reserva</em>. Atualize uma vez por mês com o saldo da corretora.</p>
        <Button variant="primary" onClick={() => setCreate({ caixa: 1 })}>Novo título</Button>
      </div>
      {snapshot.caixas.map((cx) => {
        const value = sum(cx.titles.map((t) => t.marketValue));
        const share = total ? value / total : 0;
        return (
          <Card key={cx.caixa} title={CAIXA_LABEL[cx.caixa]}
            subtitle={<span>{money(value)} · {pct(share)} da renda fixa (meta {pct(CAIXA_SHARE[cx.caixa])}) · {cx.freeRows.length} linha(s) livre(s)</span>}
            action={<Button size="sm" onClick={() => setCreate({ caixa: cx.caixa })}>Adicionar</Button>} flush>
            <div style={{ padding: "0 20px 12px" }}>
              <AllocationBar current={share} target={CAIXA_SHARE[cx.caixa]} color="var(--c-rendaFixa)" max={0.6} label={`${pct(share)} de ${pct(CAIXA_SHARE[cx.caixa])}`} />
            </div>
            {cx.titles.length === 0 ? (
              <EmptyState title="Nenhum título nesta caixa" />
            ) : (
              <Table>
                <thead><tr><th>Título</th><th>Taxa</th><th>Vencimento</th><th className="r">Investido</th><th className="r">Valor atual</th><th className="r">Rendimento</th><th /></tr></thead>
                <tbody>
                  {cx.titles.map((t) => (
                    <tr key={t.row}>
                      <td data-full><span><strong>{t.asset}</strong><span className="small muted"> · {t.broker}</span></span></td>
                      <td data-label="Taxa">{t.rate}</td>
                      <td data-label="Vencimento">{t.maturity}</td>
                      <td className="r num" data-label="Investido">{money(t.invested)}</td>
                      <td className="r num" data-label="Valor atual">
                        {money(t.marketValue)}
                        {t.valueMonth !== snapshot.currentMonth && <div><Badge tone="warning">{t.valueMonth ? `de ${MONTHS_PT[t.valueMonth - 1]}` : "sem valor do mês"}</Badge></div>}
                      </td>
                      <td className={`r num ${t.marketValue >= t.invested ? s.pos : s.neg}`} data-label="Rendimento">{signedMoney(t.marketValue - t.invested)}</td>
                      <td className="r" data-actions><Button size="sm" variant="ghost" onClick={() => setUpdate(t)}>Atualizar valor</Button></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        );
      })}
      <FixedIncomeDialog snapshot={snapshot} defaults={create} onClose={() => setCreate(null)} />
      <FixedIncomeValueDialog snapshot={snapshot} title={update} onClose={() => setUpdate(null)} />
    </div>
  );
}
