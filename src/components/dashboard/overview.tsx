import Link from "next/link";
import { buildPlan } from "@/domain/plan";
import type { PortfolioSnapshot } from "@/domain/types";
import { CLASS_LABEL } from "@/domain/layout";
import { sum } from "@/domain/math";
import { money, pct, pp, signedMoney } from "@/lib/format";
import { AllocationBar, Badge, Card, Stat, Table } from "@/components/ui";
import { CLASS_COLOR } from "./shared";
import s from "./dashboard.module.css";

export function Overview({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const included = snapshot.classes.filter((c) => c.included);
  const invested = sum(included.map((c) => c.value));
  const equityCost = sum(snapshot.positions.map((p) => p.cost));
  const equityValue = sum(snapshot.positions.map((p) => p.value));
  const unrealized = equityValue - equityCost;
  const plan = buildPlan(snapshot, { aporte: snapshot.monthlyAporte ?? 0 });
  const errors = snapshot.issues.filter((i) => i.severity === "erro").length;
  const warnings = snapshot.issues.filter((i) => i.severity === "alerta").length;
  const visible = included.filter((c) => c.targetPct > 0 || c.value > 0);
  const maxPct = Math.max(0.5, ...visible.map((c) => Math.max(c.targetPct, invested ? c.value / invested : 0))) * 1.1;

  // Papéis recomendados mais abaixo da meta (inclui os que ainda não estão na carteira): é para onde o aporte vai.
  const under = snapshot.recommended
    .map((r) => {
      const cls = included.find((c) => c.key === r.classKey);
      const pos = snapshot.positions.find((p) => p.classKey === r.classKey && p.ticker === r.ticker);
      const target = r.weight * (cls?.targetPct ?? 0) * invested;
      const value = pos?.value ?? 0;
      return { classKey: r.classKey, ticker: r.ticker, value, target, diff: value - target, held: Boolean(pos) };
    })
    .filter((d) => d.diff < -0.01)
    .sort((a, b) => a.diff - b.diff)
    .slice(0, 7);
  const largest = [...snapshot.positions].sort((a, b) => b.value - a.value)[0];

  return (
    <div className={s.grid}>
      <div className={s.kpis}>
        <Card><Stat label="Patrimônio" value={money(invested)} hint={`Perfil ${snapshot.profile}`} /></Card>
        <Card>
          <Stat label="Resultado em renda variável" value={<span className={unrealized >= 0 ? s.pos : s.neg}>{signedMoney(unrealized)}</span>}
            hint={equityCost ? `${pct(unrealized / equityCost)} sobre o custo de ${money(equityCost)}` : "Sem posições"} />
        </Card>
        <Card>
          <Stat label="Aporte do mês" value={money(snapshot.monthlyAporte ?? 0)}
            hint={<Link href="/?tab=plano">{plan.orders.length} {plan.orders.length === 1 ? "ordem" : "ordens"} · ver plano →</Link>} />
        </Card>
        <Card>
          <Stat label="Saúde da planilha" value={errors ? `${errors} erro${errors > 1 ? "s" : ""}` : "OK"}
            hint={<Link href="/?tab=saude">{warnings} alerta{warnings === 1 ? "" : "s"} · ver detalhes →</Link>} />
        </Card>
      </div>

      <div className={s.cols2}>
        <Card title="Alocação por classe" subtitle="Quanto cada classe pesa hoje, contra a meta do perfil.">
          <div className={s.allocList}>
            {visible.map((c) => {
              const current = invested ? c.value / invested : 0;
              const dev = current - c.targetPct;
              return (
                <div key={c.key} className={s.allocRow}>
                  <div className={s.allocHead}>
                    <span className={s.allocName}><span className={s.swatch} style={{ background: CLASS_COLOR[c.key] }} />{c.label}</span>
                    <span className={s.allocNums}>
                      <span className="num">{money(c.value)}</span>
                      <span className="num">{pct(current)} <span className="muted">/ {pct(c.targetPct)}</span></span>
                      <Badge tone={Math.abs(dev) < 0.02 ? "neutral" : dev > 0 ? "warning" : "info"}>{pp(dev)}</Badge>
                    </span>
                  </div>
                  <AllocationBar current={current} target={c.targetPct} color={CLASS_COLOR[c.key]} max={maxPct}
                    label={`${c.label}: ${pct(current)} atual, meta ${pct(c.targetPct)}`} />
                </div>
              );
            })}
            <div className={s.legend}>
              <span className={s.legendItem}><span className={s.legendTarget} /> meta</span>
              <span>Selo azul = abaixo da meta (recebe aporte) · selo âmbar = acima (não recebe)</span>
            </div>
          </div>
        </Card>

        <Card title="Papéis mais abaixo da meta" subtitle="Meta do papel = peso no relatório × meta da classe × patrimônio." flush>
          {under.length === 0 ? (
            <p className="small muted" style={{ padding: "8px 20px" }}>Nenhum papel recomendado está abaixo da meta.</p>
          ) : (
            <Table>
              <thead><tr><th>Papel</th><th className="r">Atual</th><th className="r">Meta</th><th className="r">Falta</th></tr></thead>
              <tbody>
                {under.map((d) => (
                  <tr key={d.classKey + d.ticker}>
                    <td data-full><span><Badge dot={CLASS_COLOR[d.classKey]}>{d.ticker}</Badge>{!d.held && <span className="small muted"> novo na carteira</span>}</span></td>
                    <td className="r num" data-label="Atual → meta">{money(d.value)}<span className={s.onlyMobile}> → {money(d.target)}</span></td>
                    <td className={`r num ${s.onlyDesktopCell}`}>{money(d.target)}</td>
                    <td className="r num" data-label="Falta"><strong>{money(-d.diff)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {largest && (
            <p className="small muted" style={{ padding: "12px 20px 16px" }}>
              Maior posição: <strong>{largest.ticker}</strong> ({CLASS_LABEL[largest.classKey]}), {pct(largest.value / (invested || 1))} do patrimônio.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
