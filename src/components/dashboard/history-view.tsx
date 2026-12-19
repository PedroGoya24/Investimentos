import type { PortfolioSnapshot } from "@/domain/types";
import { dateTime } from "@/lib/format";
import { Badge, Card, EmptyState, Table } from "@/components/ui";

const KIND_LABEL: Record<string, string> = {
  compra: "Compra", venda: "Venda", renda_fixa_novo: "Renda fixa", renda_fixa_valor: "Valor RF", aporte_mes: "Aporte", recomendacao: "Recomendação", inicializacao: "Setup",
};

export function HistoryView({ snapshot }: { snapshot: PortfolioSnapshot }) {
  return (
    <Card title="Histórico de operações" subtitle="Tudo o que o app gravou na planilha (aba app_log), do mais recente para o mais antigo." flush>
      {snapshot.log.length === 0 ? (
        <EmptyState title="Nenhuma operação registrada ainda" />
      ) : (
        <Table>
          <thead><tr><th>Quando</th><th>Tipo</th><th>Resumo</th><th>Células</th></tr></thead>
          <tbody>
            {snapshot.log.slice(0, 200).map((l) => (
              <tr key={l.row}>
                <td className="num small" data-label="Quando">{dateTime(l.timestamp)}</td>
                <td data-label="Tipo"><Badge tone={l.kind === "venda" ? "warning" : "neutral"}>{KIND_LABEL[l.kind] ?? l.kind}</Badge></td>
                <td className="small" data-full>{l.summary}</td>
                <td className="small muted" data-full style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}>{l.ranges}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
