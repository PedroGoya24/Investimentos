import { z } from "zod";

// Mensagens de validação em português.
z.config(z.locales.pt());
import { a1 } from "./a1";
import {
  ALOCACAO,
  APP_LOG_HEADER,
  CAIXA_LABEL,
  CLASS_LABEL,
  EQUITY_CLASSES,
  RENDA_FIXA,
  RENDA_VARIAVEL,
  TAB,
} from "./layout";
import { roundCents } from "./math";
import type { Cell, EquityClass, PortfolioSnapshot } from "./types";

export interface CellWrite {
  range: string;
  values: Cell[][];
}

/** Uma escrita planejada: o que o usuário vê na prévia é exatamente o que será executado. */
export interface WritePlan {
  opId: string;
  kind: OperationKind;
  summary: string;
  writes: CellWrite[];
  /** Intervalos que precisam continuar vazios no momento da escrita (checagem otimista). */
  expectEmpty: string[];
  detail: Record<string, unknown>;
}

export type OperationKind = "compra" | "venda" | "renda_fixa_novo" | "renda_fixa_valor" | "aporte_mes" | "recomendacao";

export class OperationError extends Error {}

const opId = z.string().regex(/^[a-zA-Z0-9-]{8,64}$/, "ID de operação inválido");
const classKey = z.enum(EQUITY_CLASSES as unknown as [EquityClass, ...EquityClass[]]);
const ticker = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{3,12}$/, "Código do papel inválido");
const money = z.coerce.number({ error: "Informe o valor em reais" }).finite().positive("Informe um valor maior que zero").max(10_000_000);

export const tradeInput = z.object({
  opId,
  classKey,
  ticker,
  quantity: z.coerce.number({ error: "Informe a quantidade" }).finite().positive("Quantidade deve ser maior que zero").max(1_000_000),
  unitPrice: money,
});
export type TradeInput = z.infer<typeof tradeInput>;

export const fixedIncomeInput = z.object({
  opId,
  caixa: z.coerce.number().int().min(1).max(4),
  maturity: z.string().trim().min(4, "Informe o ano de vencimento").max(20),
  broker: z.string().trim().min(2, "Informe a corretora").max(60),
  asset: z.string().trim().min(2, "Informe o título").max(80),
  rate: z.string().trim().min(2, "Informe a taxa").max(40),
  amount: money,
});
export type FixedIncomeInput = z.infer<typeof fixedIncomeInput>;

export const fixedIncomeValueInput = z.object({
  opId,
  row: z.coerce.number().int().min(1).max(500),
  amount: money,
});

export const aporteInput = z.object({ opId, amount: z.coerce.number({ error: "Informe o valor do aporte" }).finite().min(0).max(10_000_000) });

export const recommendationInput = z.object({
  opId,
  ticker,
  classKey,
  ceilingPrice: z.union([z.literal(""), z.coerce.number({ error: "Preço-teto inválido" }).finite().positive("Preço-teto deve ser maior que zero")]).optional(),
  action: z.enum(["comprar", "manter", "vender"]),
});

function ledgerCols(classKey: EquityClass) {
  const col = RENDA_VARIAVEL.columns[classKey];
  return { col, colEnd: col + 2 };
}

function nextLedgerRow(snapshot: PortfolioSnapshot, classKey: EquityClass): number {
  const ledger = snapshot.ledger.find((l) => l.classKey === classKey);
  const row = ledger?.nextRow ?? RENDA_VARIAVEL.firstRow;
  if (row > RENDA_VARIAVEL.lastRow) {
    throw new OperationError(`O livro de ${CLASS_LABEL[classKey]} em renda variável está cheio (linha ${RENDA_VARIAVEL.lastRow}).`);
  }
  return row;
}

export function planBuy(snapshot: PortfolioSnapshot, input: TradeInput): WritePlan {
  const total = roundCents(input.quantity * input.unitPrice);
  const row = nextLedgerRow(snapshot, input.classKey);
  const { col, colEnd } = ledgerCols(input.classKey);
  const range = a1(TAB.rendaVariavel, row, col, row, colEnd);
  return {
    opId: input.opId,
    kind: "compra",
    summary: `Compra de ${input.quantity} ${input.ticker} a ${fmt(input.unitPrice)} (total ${fmt(total)})`,
    writes: [{ range, values: [[input.ticker, input.quantity, total]] }],
    expectEmpty: [range],
    detail: { ...input, total, row },
  };
}

export function planSell(snapshot: PortfolioSnapshot, input: TradeInput): WritePlan {
  const position = snapshot.positions.find((p) => p.classKey === input.classKey && p.ticker === input.ticker);
  if (!position || position.quantity <= 0) throw new OperationError(`Você não tem ${input.ticker} em ${CLASS_LABEL[input.classKey]}.`);
  if (input.quantity > position.quantity + 1e-9) {
    throw new OperationError(`Você tem ${position.quantity} ${input.ticker}; não dá para vender ${input.quantity}.`);
  }
  const avg = position.averagePrice ?? 0;
  const costOut = roundCents(input.quantity * avg);
  const proceeds = roundCents(input.quantity * input.unitPrice);
  const realized = roundCents(proceeds - costOut);
  const row = nextLedgerRow(snapshot, input.classKey);
  const { col, colEnd } = ledgerCols(input.classKey);
  const range = a1(TAB.rendaVariavel, row, col, row, colEnd);
  return {
    opId: input.opId,
    kind: "venda",
    summary: `Venda de ${input.quantity} ${input.ticker} a ${fmt(input.unitPrice)} (resultado ${fmt(realized)})`,
    writes: [{ range, values: [[input.ticker, -input.quantity, -costOut]] }],
    expectEmpty: [range],
    detail: { ...input, proceeds, costOut, averagePrice: avg, realized, row },
  };
}

export function planFixedIncome(snapshot: PortfolioSnapshot, input: FixedIncomeInput): WritePlan {
  const section = snapshot.caixas.find((c) => c.caixa === input.caixa);
  if (!section) throw new OperationError(`Caixa ${input.caixa} não encontrada na planilha.`);
  const row = section.freeRows[0];
  if (!row) {
    throw new OperationError(
      `Não há linha livre na ${CAIXA_LABEL[section.caixa]}. Insira uma linha antes do "TOTAL CAIXA ${section.caixa}" na planilha e tente de novo.`,
    );
  }
  const c = RENDA_FIXA.cols;
  const monthCol = RENDA_FIXA.monthCol(snapshot.currentMonth);
  const base = a1(TAB.rendaFixa, row, c.maturity, row, c.invested);
  const month = a1(TAB.rendaFixa, row, monthCol);
  return {
    opId: input.opId,
    kind: "renda_fixa_novo",
    summary: `Novo título na caixa ${input.caixa}: ${input.asset} (${fmt(input.amount)})`,
    writes: [
      { range: base, values: [[input.maturity, input.broker, input.asset, input.rate, null, input.amount]] },
      { range: month, values: [[input.amount]] },
    ],
    expectEmpty: [base, month],
    detail: { ...input, row },
  };
}

export function planFixedIncomeValue(snapshot: PortfolioSnapshot, input: z.infer<typeof fixedIncomeValueInput>): WritePlan {
  const title = snapshot.caixas.flatMap((c) => c.titles).find((t) => t.row === input.row);
  if (!title) throw new OperationError(`Não há título de renda fixa na linha ${input.row}.`);
  const range = a1(TAB.rendaFixa, input.row, RENDA_FIXA.monthCol(snapshot.currentMonth));
  return {
    opId: input.opId,
    kind: "renda_fixa_valor",
    summary: `Valor de mercado de ${title.asset}: ${fmt(input.amount)}`,
    writes: [{ range, values: [[input.amount]] }],
    expectEmpty: [],
    detail: { ...input, asset: title.asset, previous: title.marketValue },
  };
}

export function planAporte(_snapshot: PortfolioSnapshot, input: z.infer<typeof aporteInput>): WritePlan {
  const range = a1(TAB.alocacao, ALOCACAO.aporteCell.row, ALOCACAO.aporteCell.col);
  return {
    opId: input.opId,
    kind: "aporte_mes",
    summary: `Aporte do mês definido em ${fmt(input.amount)}`,
    writes: [{ range, values: [[input.amount]] }],
    expectEmpty: [],
    detail: { ...input },
  };
}

export function planRecommendation(snapshot: PortfolioSnapshot, input: z.infer<typeof recommendationInput>): WritePlan {
  if (!snapshot.appTabs.recommendations) throw new OperationError("Crie as abas do app antes (aba Saúde da planilha).");
  const existing = snapshot.meta.find((m) => m.ticker === input.ticker);
  const row = existing?.row ?? Math.max(1, ...snapshot.meta.map((m) => m.row)) + 1;
  const range = a1(TAB.appRecomendacoes, row, 1, row, 6);
  const ceiling = input.ceilingPrice === "" || input.ceilingPrice === undefined ? null : input.ceilingPrice;
  return {
    opId: input.opId,
    kind: "recomendacao",
    summary: `${input.ticker}: ${input.action}${ceiling ? `, teto ${fmt(ceiling)}` : ", sem teto"}`,
    writes: [
      {
        range,
        values: [[input.ticker, input.classKey, ceiling, input.action, priceFormula(input.ticker, input.classKey, snapshot.formulaSeparator), new Date().toISOString()]],
      },
    ],
    expectEmpty: existing ? [] : [range],
    detail: { ...input, row },
  };
}

/** Fórmula de cotação usada na aba do app (mesmo padrão da aba alocação). */
export function priceFormula(tickerCode: string, classKey: EquityClass, sep: ";" | "," = ";"): string {
  if (classKey === "internacional") {
    return `=IFERROR(GOOGLEFINANCE("BVMF:${tickerCode}"${sep}"price")${sep}IFERROR(GOOGLEFINANCE("${tickerCode}"${sep}"price")${sep}""))`;
  }
  if (classKey === "cripto") return `=IFERROR(GOOGLEFINANCE("CURRENCY:${tickerCode}")${sep}"")`;
  return `=IFERROR(GOOGLEFINANCE("BVMF:${tickerCode}")${sep}"")`;
}

/** Linha do app_log para uma operação executada. */
export function logRow(plan: WritePlan, at = new Date()): Cell[] {
  return [
    plan.opId,
    at.toISOString(),
    plan.kind,
    plan.summary,
    plan.writes.map((w) => w.range).join(" ; "),
    JSON.stringify(plan.detail),
  ];
}

export const LOG_HEADER = APP_LOG_HEADER;

function fmt(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
