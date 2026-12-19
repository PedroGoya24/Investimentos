import "server-only";
import { cache } from "react";
import { a1 } from "@/domain/a1";
import { TAB } from "@/domain/layout";
import { logRow, OperationError, priceFormula, type WritePlan } from "@/domain/operations";
import { LayoutError, parseWorkbook } from "@/domain/parse";
import type { Cell, PortfolioSnapshot } from "@/domain/types";
import { ConfigError, getEnv } from "./env";
import { APP_TABS, getGateway, type SheetGateway } from "./gateway";

export type LoadResult =
  | { ok: true; snapshot: PortfolioSnapshot; mode: "sheets" | "demo" }
  | { ok: false; error: string; mode: "sheets" | "demo" };

/** Uma leitura por requisição (React cache). */
export const loadPortfolio = cache(async (): Promise<LoadResult> => {
  let gateway: SheetGateway;
  try {
    gateway = getGateway();
  } catch (e) {
    return { ok: false, error: (e as Error).message, mode: getEnv().mode };
  }
  try {
    const snapshot = parseWorkbook(await gateway.readWorkbook());
    return { ok: true, snapshot, mode: gateway.mode };
  } catch (e) {
    const message = e instanceof LayoutError ? `Layout da planilha não reconhecido: ${e.message}` : (e as Error).message;
    return { ok: false, error: message, mode: gateway.mode };
  }
});

export type ExecResult =
  | { ok: true; status: "executado" | "ja_registrado"; summary: string; ranges: string[]; mode: "sheets" | "demo" }
  | { ok: false; error: string };

/**
 * Executa uma escrita com as garantias da ADR-004:
 * leitura fresca → idempotência pelo app_log → checagem otimista → escrita → log.
 */
export async function executePlan(
  build: (snapshot: PortfolioSnapshot) => WritePlan,
  injected?: SheetGateway,
): Promise<ExecResult> {
  try {
    const gateway = injected ?? getGateway();
    const snapshot = parseWorkbook(await gateway.readWorkbook());
    const plan = build(snapshot);
    if (snapshot.log.some((l) => l.opId === plan.opId)) {
      return { ok: true, status: "ja_registrado", summary: plan.summary, ranges: plan.writes.map((w) => w.range), mode: gateway.mode };
    }
    if (plan.expectEmpty.length) {
      const current = await gateway.readRanges(plan.expectEmpty);
      const busy = plan.expectEmpty.filter((_, i) => current[i]?.some((row) => row.some((c) => c !== null && c !== "")));
      if (busy.length) {
        return {
          ok: false,
          error: `A planilha mudou desde a última leitura (${busy.join(", ")} não está mais vazio). Recarregue e tente de novo.`,
        };
      }
    }
    await gateway.writeRanges(plan.writes);
    await gateway.ensureTab(TAB.appLog, APP_TABS[0][1]);
    await gateway.appendRow(TAB.appLog, logRow(plan));
    return { ok: true, status: "executado", summary: plan.summary, ranges: plan.writes.map((w) => w.range), mode: gateway.mode };
  } catch (e) {
    if (e instanceof OperationError || e instanceof LayoutError || e instanceof ConfigError) return { ok: false, error: e.message };
    return { ok: false, error: `Falha ao escrever na planilha: ${(e as Error).message}` };
  }
}

/** Cria as abas do app e cadastra os papéis recomendados com a fórmula de cotação. */
export async function initAppTabs(injected?: SheetGateway): Promise<ExecResult> {
  try {
    const gateway = injected ?? getGateway();
    const created: string[] = [];
    for (const [tab, header] of APP_TABS) if (await gateway.ensureTab(tab, header)) created.push(tab);
    const snapshot = parseWorkbook(await gateway.readWorkbook());
    const known = new Set(snapshot.meta.map((m) => m.ticker));
    const missing = snapshot.recommended.filter((r) => !known.has(r.ticker));
    let row = Math.max(1, ...snapshot.meta.map((m) => m.row)) + 1;
    const now = new Date().toISOString();
    const writes = missing.map((r) => ({
      range: a1(TAB.appRecomendacoes, row++, 1, row - 1, 6),
      values: [[r.ticker, r.classKey, null, "comprar", priceFormula(r.ticker, r.classKey, snapshot.formulaSeparator), now] as Cell[]],
    }));
    await gateway.writeRanges(writes);
    const summary =
      `${created.length ? `Abas criadas: ${created.join(", ")}. ` : "Abas do app já existiam. "}` +
      `${missing.length} papel(is) recomendado(s) cadastrado(s) em app_recomendacoes.`;
    await gateway.appendRow(TAB.appLog, [`init-${Date.now()}`, now, "inicializacao", summary, writes.map((w) => w.range).join(" ; "), "{}"]);
    return { ok: true, status: "executado", summary, ranges: writes.map((w) => w.range), mode: gateway.mode };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
