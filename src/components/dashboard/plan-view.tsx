"use client";
import { useMemo, useState, useTransition } from "react";
import { CAIXA_LABEL, CLASS_LABEL } from "@/domain/layout";
import { buildPlan, executedThisMonth } from "@/domain/plan";
import type { CaixaKey, PortfolioSnapshot } from "@/domain/types";
import { money, newOpId, pct, qty } from "@/lib/format";
import { aporteAction } from "@/app/actions";
import { AllocationBar, Badge, Banner, Button, Card, EmptyState, Field, Input, Table } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { FixedIncomeDialog, TradeDialog, toInput, toNum, type TradeDefaults } from "./operation-dialogs";
import { CLASS_COLOR } from "./shared";
import s from "./dashboard.module.css";

export function PlanView({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const [aporteText, setAporteText] = useState(toInput(snapshot.monthlyAporte));
  const [titles, setTitles] = useState<Record<2 | 3 | 4, number>>({ 2: 1, 3: 1, 4: 1 });
  const [trade, setTrade] = useState<TradeDefaults | null>(null);
  const [fixed, setFixed] = useState<{ caixa: CaixaKey; amount?: number } | null>(null);
  const [saving, startSaving] = useTransition();
  const toast = useToast();

  const aporte = toNum(aporteText) ?? 0;
  const executed = useMemo(() => executedThisMonth(snapshot), [snapshot]);
  const remaining = Math.max(0, aporte - executed.total);
  const plan = useMemo(() => buildPlan(snapshot, { aporte: remaining, titlesPerCaixa: titles }), [snapshot, remaining, titles]);
  const ordersTotal = plan.orders.reduce((a, o) => a + o.total, 0);
  const rfTotal = plan.caixas.reduce((a, c) => a + c.amount, 0);
  const dirty = Math.abs((snapshot.monthlyAporte ?? 0) - aporte) > 0.004;
  const visibleClasses = plan.classes.filter((c) => c.targetPct > 0 || c.current > 0);

  const saveAporte = () =>
    startSaving(async () => {
      const r = await aporteAction({ opId: newOpId(), amount: aporte });
      toast(r.ok
        ? { tone: "ok", title: r.mode === "demo" ? "Aporte salvo só na planilha fictícia (modo demonstração)" : "Aporte salvo em alocação!G14", detail: money(aporte) }
        : { tone: "err", title: "Não foi gravado", detail: r.error });
    });

  return (
    <div className={s.planCols}>
      <div className={`${s.grid} ${s.areaAporte}`}>
        <Card title="Quanto vou aportar" subtitle="O plano recalcula na hora. A planilha só muda quando você confirmar.">
          <div className={s.grid} style={{ gap: 16 }}>
            <Field label="Valor do aporte (R$)" htmlFor="aporte" hint={`Na planilha hoje: ${money(snapshot.monthlyAporte ?? 0)}`}>
              <Input id="aporte" large inputMode="decimal" value={aporteText} onChange={(e) => setAporteText(e.target.value)} placeholder="2.000,00" />
            </Field>
            <Button variant="primary" onClick={saveAporte} loading={saving} disabled={!dirty || aporte < 0}>
              {dirty ? "Salvar aporte na planilha" : "Aporte salvo na planilha"}
            </Button>
          </div>
        </Card>
      </div>
      <div className={`${s.grid} ${s.areaTitles}`}>
        <Card title="Títulos novos por caixa" subtitle={`Limite de 0,5% do patrimônio por título: ${money(plan.caixas[1]?.perTitleCap ?? 0)}.`}>
          {([2, 3, 4] as const).map((c) => (
            <div key={c} className={s.caixaRow}>
              <span className="small">{CAIXA_LABEL[c]}</span>
              <span className={s.stepper}>
                <button type="button" aria-label={`Menos títulos na caixa ${c}`} onClick={() => setTitles((t) => ({ ...t, [c]: Math.max(0, t[c] - 1) }))}>−</button>
                <span aria-live="polite">{titles[c]}</span>
                <button type="button" aria-label={`Mais títulos na caixa ${c}`} onClick={() => setTitles((t) => ({ ...t, [c]: Math.min(20, t[c] + 1) }))}>+</button>
              </span>
            </div>
          ))}
          <p className="small muted" style={{ marginTop: 8 }}>Mais títulos diferentes = mais renda fixa cabe no limite. A caixa 1 (Tesouro) não tem limite.</p>
        </Card>
      </div>

      <div className={`${s.grid} ${s.areaResults}`}>
        <div className={s.summary}>
          <div>
            <span className="muted small">{executed.total > 0 ? "Restante do aporte" : "Aporte"}</span>
            <div className="num" style={{ fontFamily: "var(--font-serif)", fontSize: 22 }}>{money(plan.aporte)}</div>
            {executed.total > 0 && <span className="small muted">{money(executed.total)} já executados</span>}
          </div>
          <div><span className="muted small">Renda variável</span><div className="num" style={{ fontFamily: "var(--font-serif)", fontSize: 22 }}>{money(ordersTotal)}</div></div>
          <div><span className="muted small">Renda fixa</span><div className="num" style={{ fontFamily: "var(--font-serif)", fontSize: 22 }}>{money(rfTotal)}</div></div>
          <div><span className="muted small">Fica em caixa</span><div className="num" style={{ fontFamily: "var(--font-serif)", fontSize: 22 }}>{money(plan.leftover)}</div></div>
        </div>

        {executed.items.length > 0 && (
          <Banner tone="positive">
            <span>
              <strong>Já registrado neste mês:</strong>{" "}
              {executed.items.map((i) => `${i.label} ${money(i.amount)}`).join(" · ")}. O plano abaixo usa só o restante do aporte.
            </span>
          </Banner>
        )}

        {plan.aporte <= 0 ? (
          <Card>
            <EmptyState title={aporte > 0 ? "Aporte do mês concluído" : "Informe o valor do aporte"}>
              {aporte > 0 ? "Tudo o que estava previsto já foi registrado. Aumente o valor se houver mais dinheiro para aportar." : "O plano mostra o que comprar em cada classe e em cada papel."}
            </EmptyState>
          </Card>
        ) : (
          <>
            <Card title="Para onde vai o dinheiro" subtitle="Só recebe aporte quem está abaixo da meta. Barra clara = como fica depois." flush>
              <Table>
                <thead><tr><th>Classe</th><th className="r">Recebe</th><th className="r">Hoje</th><th className="r">Meta</th><th style={{ width: "32%" }}>Depois do aporte</th></tr></thead>
                <tbody>
                  {visibleClasses.map((c) => (
                    <tr key={c.key}>
                      <td data-label=""><Badge dot={CLASS_COLOR[c.key]}>{c.label}</Badge></td>
                      <td className="r num" data-label="Recebe"><strong>{c.spent > 0 ? money(c.spent) : "—"}</strong></td>
                      <td className="r num" data-label="Hoje">{pct(c.currentPct)}</td>
                      <td className="r num" data-label="Meta">{pct(c.targetPct)}</td>
                      <td data-full><AllocationBar current={c.currentPct} after={c.afterPct} target={c.targetPct} color={CLASS_COLOR[c.key]} max={0.6}
                        label={`${c.label}: de ${pct(c.currentPct)} para ${pct(c.afterPct)}, meta ${pct(c.targetPct)}`} /></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>

            <Card title="Ordens de renda variável" subtitle="Quantidades inteiras ao preço atual da planilha. Ao executar na corretora, registre o preço real." flush>
              {plan.orders.length === 0 ? (
                <EmptyState title="Nenhuma compra de renda variável">As classes de renda variável estão na meta ou acima dela.</EmptyState>
              ) : (
                <div className={s.orders}>
                  {plan.orders.map((o) => {
                    const key = `${o.classKey}:${o.ticker}`;
                    return (
                      <div key={key} className={s.order}>
                        <div className={s.orderMain}>
                          <span className={s.orderTicker}><Badge dot={CLASS_COLOR[o.classKey]}>{CLASS_LABEL[o.classKey]}</Badge>{o.ticker}</span>
                          <span className="small muted">{qty(o.quantity)} × {money(o.price)} · hoje {qty(o.currentQty)} → {qty(o.currentQty + o.quantity)} · meta {money(o.targetValue)}</span>
                        </div>
                        <span className={`${s.orderTotal} num`}>{money(o.total)}</span>
                        <Button size="sm" onClick={() => setTrade({ mode: "compra", classKey: o.classKey, ticker: o.ticker, quantity: o.quantity, unitPrice: o.price })}>Registrar</Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card title="Renda fixa por caixa" subtitle="Escolha o título na corretora respeitando a taxa mínima do relatório." flush>
              <div className={s.orders}>
                {plan.caixas.map((c) => {
                  return (
                    <div key={c.caixa} className={s.order}>
                      <div className={s.orderMain}>
                        <span className={s.orderTicker}>{CAIXA_LABEL[c.caixa]}</span>
                        <span className="small muted">
                          tem {money(c.current)} · meta {money(c.target)}
                          {c.cap !== null && ` · teto ${money(c.cap)} (${c.titles} título${c.titles === 1 ? "" : "s"} × ${money(c.perTitleCap)})`}
                        </span>
                      </div>
                      <span className={`${s.orderTotal} num`}>{c.amount > 0 ? money(c.amount) : "—"}</span>
                      {c.amount > 0 ? <Button size="sm" onClick={() => setFixed({ caixa: c.caixa, amount: c.amount })}>Registrar</Button> : <span />}
                    </div>
                  );
                })}
              </div>
            </Card>

            {(plan.leftover > 0 || plan.leftoverReasons.length > 0) && (
              <Banner tone="warning">
                <div style={{ display: "grid", gap: 6 }}>
                  <strong>{money(plan.leftover)} ficam em caixa</strong>
                  <ul className={s.reasons}>{plan.leftoverReasons.map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
              </Banner>
            )}
          </>
        )}

        {plan.blocked.length > 0 && (
          <Card title="Papéis abaixo da meta que não entram no plano" flush>
            <Table>
              <tbody>
                {plan.blocked.map((b) => (
                  <tr key={b.classKey + b.ticker}><td style={{ width: 140 }} data-full><Badge dot={CLASS_COLOR[b.classKey]}>{b.ticker}</Badge></td><td className="small" data-full>{b.reason}</td></tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )}

        {plan.sells.length > 0 && (
          <Card title="Vendas sugeridas" subtitle="Não entram no aporte. Venda pelo preço de mercado e registre aqui." flush>
            <Table>
              <tbody>
                {plan.sells.map((v) => (
                  <tr key={v.classKey + v.ticker}>
                    <td style={{ width: 140 }} data-label=""><Badge dot={CLASS_COLOR[v.classKey]}>{v.ticker}</Badge></td>
                    <td className="r num" data-label="Posição">{qty(v.quantity)} · {money(v.value)}</td>
                    <td className="small" data-full>{v.reason}</td>
                    <td className="r" data-actions>
                      <Button size="sm" variant="ghost" onClick={() => setTrade({ mode: "venda", classKey: v.classKey, ticker: v.ticker, quantity: v.quantity, unitPrice: snapshot.positions.find((p) => p.ticker === v.ticker)?.price })}>Registrar venda</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )}
      </div>

      <TradeDialog snapshot={snapshot} defaults={trade} onClose={() => setTrade(null)} />
      <FixedIncomeDialog snapshot={snapshot} defaults={fixed} onClose={() => setFixed(null)} />
    </div>
  );
}
