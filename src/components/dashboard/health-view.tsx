"use client";
import { useTransition } from "react";
import type { IssueSeverity, PortfolioSnapshot } from "@/domain/types";
import { initTabsAction } from "@/app/actions";
import { Badge, Banner, Button, Card, EmptyState } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import s from "./dashboard.module.css";

const ORDER: IssueSeverity[] = ["erro", "alerta", "info"];
const TONE = { erro: "negative", alerta: "warning", info: "info" } as const;

export function InitTabsButton() {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <Button variant="primary" loading={pending} onClick={() => start(async () => {
      const r = await initTabsAction();
      toast(r.ok ? { tone: "ok", title: r.mode === "demo" ? "Abas prontas na planilha fictícia (modo demonstração)" : "Abas do app prontas", detail: r.summary } : { tone: "err", title: "Não foi possível criar as abas", detail: r.error });
    })}>Criar abas do app na planilha</Button>
  );
}

export function HealthView({ snapshot, mode }: { snapshot: PortfolioSnapshot; mode: "sheets" | "demo" }) {
  const issues = [...snapshot.issues].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
  const missingTabs = !snapshot.appTabs.log || !snapshot.appTabs.recommendations;
  return (
    <div className={s.grid}>
      {missingTabs && (
        <Banner tone="info">
          <div style={{ display: "grid", gap: 8 }}>
            <span>O app guarda o histórico de operações em <strong>app_log</strong> e o preço-teto em <strong>app_recomendacoes</strong>. Essas abas ainda não existem nesta planilha.</span>
            <div><InitTabsButton /></div>
          </div>
        </Banner>
      )}
      <Card title="Checagens da planilha" subtitle="O app confere a planilha a cada leitura. Nada aqui é corrigido automaticamente." flush>
        {issues.length === 0 ? (
          <EmptyState title="Tudo certo">Nenhuma inconsistência encontrada.</EmptyState>
        ) : (
          issues.map((i) => (
            <div key={i.id} className={s.issue}>
              <div className={s.issueHead}>
                <Badge tone={TONE[i.severity]}>{i.severity}</Badge>
                <strong>{i.title}</strong>
                {i.where && <span className={s.where}>{i.where}</span>}
              </div>
              <p className="small" style={{ color: "var(--ink-2)" }}>{i.detail}</p>
            </div>
          ))
        )}
      </Card>
      <Card title="Regras de escrita do app" subtitle="Para a planilha continuar sendo a fonte da verdade.">
        <ul className={s.reasons}>
          <li>Compras e vendas viram linhas novas no fim do livro da <em>renda variável</em>. Linhas antigas nunca são editadas.</li>
          <li>Renda fixa: título novo na primeira linha livre da caixa; valor de mercado na coluna do mês.</li>
          <li>Na <em>alocação</em>, o app só escreve o aporte do mês (G14). Nenhuma fórmula é tocada.</li>
          <li>Toda escrita mostra uma prévia, é conferida de novo antes de gravar e entra no <em>app_log</em>.</li>
          {mode === "demo" && <li><strong>Modo demonstração:</strong> as escritas ficam em memória e somem ao reiniciar o servidor.</li>}
        </ul>
      </Card>
    </div>
  );
}
