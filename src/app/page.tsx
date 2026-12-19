import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { CLASS_LABEL } from "@/domain/layout";
import { dateTime } from "@/lib/format";
import { loadPortfolio } from "@/server/portfolio";
import { authRequired } from "@/server/session-token";
import { logoutAction } from "./actions";
import { Badge, Banner, Button, Card } from "@/components/ui";
import { FixedIncomeView } from "@/components/dashboard/fixed-income-view";
import { HealthView } from "@/components/dashboard/health-view";
import { HistoryView } from "@/components/dashboard/history-view";
import { Overview } from "@/components/dashboard/overview";
import { PlanView } from "@/components/dashboard/plan-view";
import { PortfolioView } from "@/components/dashboard/portfolio-view";
import { RecommendationsView } from "@/components/dashboard/recommendations-view";
import { TABS, type TabId } from "@/components/dashboard/shared";
import s from "@/components/dashboard/dashboard.module.css";

export default function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

function DashboardSkeleton() {
  return (
    <main className={s.shell} aria-busy="true">
      <header className={s.top}>
        <div className={s.brand}>
          <span className={s.eyebrow}>Caderno de aportes</span>
          <h1>Lendo a planilha…</h1>
        </div>
      </header>
      <div className={s.skeletonRow}>{[0, 1, 2, 3].map((i) => <div key={i} className={s.skeleton} />)}</div>
      <div className={s.skeleton} style={{ height: 280 }} />
    </main>
  );
}

async function Dashboard({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await connection(); // sempre lê a planilha na hora da requisição
  const { tab: rawTab } = await searchParams;
  const tab: TabId = (TABS.find((t) => t.id === rawTab)?.id ?? "visao") as TabId;
  const result = await loadPortfolio();

  return (
    <main className={s.shell}>
      <header className={s.top}>
        <div className={s.brand}>
          <span className={s.eyebrow}>Caderno de aportes</span>
          <h1>{TABS.find((t) => t.id === tab)?.label}</h1>
        </div>
        <div className={s.topMeta}>
          {result.mode === "demo" && <Badge tone="warning">Modo demonstração</Badge>}
          {result.ok && <Badge>Perfil {result.snapshot.profile}</Badge>}
          {result.ok && <span className="small muted">Lido às {dateTime(result.snapshot.readAt)}</span>}
          <Link href={`/?tab=${tab}`} className="small" prefetch={false}>Recarregar</Link>
          {authRequired() && (
            <form action={logoutAction}><Button size="sm" variant="ghost" type="submit">Sair</Button></form>
          )}
        </div>
      </header>

      <nav className={s.nav} aria-label="Seções">
        {TABS.map((t) => {
          const errors = result.ok && t.id === "saude" ? result.snapshot.issues.filter((i) => i.severity === "erro").length : 0;
          const warns = result.ok && t.id === "saude" ? result.snapshot.issues.filter((i) => i.severity === "alerta").length : 0;
          return (
            <Link key={t.id} href={`/?tab=${t.id}`} className={`${s.navLink} ${t.id === tab ? s.navActive : ""}`} aria-current={t.id === tab ? "page" : undefined}>
              {t.label}
              {errors > 0 ? <span className={s.count}>{errors}</span> : warns > 0 ? <span className={`${s.count} ${s.countWarn}`}>{warns}</span> : null}
            </Link>
          );
        })}
      </nav>

      {result.mode === "demo" && (
        <Banner tone="warning">
          <span><strong>Modo demonstração: nada do que você registrar aqui chega à sua planilha.</strong> Sem o arquivo <code>.env.local</code> com <code>SHEET_ID</code> e <code>GOOGLE_SERVICE_ACCOUNT_JSON</code>, o app usa uma planilha fictícia em memória. Veja o README, seção “Conectar a planilha real”.</span>
        </Banner>
      )}

      {!result.ok ? (
        <Card title="Não consegui ler a planilha">
          <p>{result.error}</p>
          <p className="small muted" style={{ marginTop: 8 }}>Nada foi gravado. Corrija o problema e recarregue.</p>
        </Card>
      ) : (
        <>
          {tab === "visao" && <Overview snapshot={result.snapshot} />}
          {tab === "plano" && <PlanView snapshot={result.snapshot} />}
          {tab === "carteira" && <PortfolioView snapshot={result.snapshot} />}
          {tab === "renda-fixa" && <FixedIncomeView snapshot={result.snapshot} />}
          {tab === "recomendacoes" && <RecommendationsView snapshot={result.snapshot} />}
          {tab === "saude" && <HealthView snapshot={result.snapshot} mode={result.mode} />}
          {tab === "historico" && <HistoryView snapshot={result.snapshot} />}
        </>
      )}

      <footer className={s.footer}>
        Classes: {Object.values(CLASS_LABEL).join(" · ")}. O app organiza a regra da carteira; a decisão de investir é sua.
      </footer>
    </main>
  );
}
