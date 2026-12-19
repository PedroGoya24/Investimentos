import { a1, indexToCol } from "./a1";
import {
  ALOCACAO,
  CLASS_LABEL,
  EQUITY_CLASSES,
  RECOMENDACOES,
  RENDA_FIXA,
  RENDA_VARIAVEL,
  TAB,
  classFromLabel,
} from "./layout";
import { parseNumber, roundCents, sum } from "./math";
import type {
  CaixaKey,
  CaixaSection,
  Cell,
  ClassKey,
  ClassRow,
  EquityClass,
  Grid,
  IntegrityIssue,
  LedgerColumn,
  LogEntry,
  PortfolioSnapshot,
  Position,
  RawWorkbook,
  RecommendationAction,
  RecommendationMeta,
  RecommendedTicker,
} from "./types";

/** Lê uma célula 1-based. */
export function cell(grid: Grid | undefined, row: number, col: number): Cell {
  return grid?.[row - 1]?.[col - 1] ?? null;
}

export function text(v: Cell): string {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

export function isEmpty(v: Cell): boolean {
  return text(v) === "";
}

function normTicker(v: Cell): string {
  return text(v).toUpperCase();
}

export interface ParseOptions {
  now?: Date;
}

export class LayoutError extends Error {}

export function parseWorkbook(raw: RawWorkbook, opts: ParseOptions = {}): PortfolioSnapshot {
  const now = opts.now ?? new Date();
  const currentMonth = now.getMonth() + 1;
  const issues: IntegrityIssue[] = [];

  const aloc = raw.tabs[TAB.alocacao];
  const rv = raw.tabs[TAB.rendaVariavel];
  const rf = raw.tabs[TAB.rendaFixa];
  const rec = raw.tabs[TAB.recomendacoes];
  if (!aloc || !rv || !rf || !rec) {
    const missing = [TAB.alocacao, TAB.rendaVariavel, TAB.rendaFixa, TAB.recomendacoes].filter((t) => !raw.tabs[t]);
    throw new LayoutError(`Abas obrigatórias não encontradas: ${missing.join(", ")}`);
  }

  // --- Perfil e metas por classe -------------------------------------------------------------
  const profile = text(cell(aloc, ALOCACAO.profileCell.row, ALOCACAO.profileCell.col));
  let profileCol: number | null = null;
  for (let c = RECOMENDACOES.profileCols.first; c <= RECOMENDACOES.profileCols.last; c++) {
    if (text(cell(rec, RECOMENDACOES.profileHeaderRow, c)).toLowerCase() === profile.toLowerCase()) profileCol = c;
  }
  if (profileCol === null) {
    throw new LayoutError(`Perfil "${profile}" (alocação!F2) não encontrado em recomendações!C15:I15.`);
  }
  const targetByClass = new Map<ClassKey, number>();
  for (let r = RECOMENDACOES.classRows.first; r <= RECOMENDACOES.classRows.last; r++) {
    const key = classFromLabel(text(cell(rec, r, 2)));
    if (key) targetByClass.set(key, parseNumber(cell(rec, r, profileCol)) ?? 0);
  }
  const targetSum = sum([...targetByClass.values()]);
  if (Math.abs(targetSum - 1) > 0.0005) {
    issues.push({
      id: "metas-classes",
      severity: "erro",
      title: "Metas por classe não somam 100%",
      detail: `As metas do perfil "${profile}" somam ${(targetSum * 100).toFixed(2)}%.`,
      where: `recomendações!${indexToCol(profileCol)}16:${indexToCol(profileCol)}22`,
    });
  }

  // --- Recomendações por papel ---------------------------------------------------------------
  const recommended: RecommendedTicker[] = [];
  for (const classKey of EQUITY_CLASSES) {
    const col = RECOMENDACOES.tickerCols[classKey];
    let weights = 0;
    for (let r = RECOMENDACOES.tickerRows.first; r <= RECOMENDACOES.tickerRows.last; r++) {
      const ticker = normTicker(cell(rec, r, col));
      if (!ticker) continue;
      const weight = parseNumber(cell(rec, r, col + 1)) ?? 0;
      weights += weight;
      recommended.push({ classKey, ticker, weight });
    }
    if (weights > 0 && Math.abs(weights - 1) > 0.002) {
      issues.push({
        id: `pesos-${classKey}`,
        severity: "alerta",
        title: `Pesos de ${CLASS_LABEL[classKey]} não somam 100%`,
        detail: `Os papéis recomendados somam ${(weights * 100).toFixed(2)}%. O plano usa os pesos como estão.`,
        where: `recomendações!${indexToCol(col)}15:${indexToCol(col + 1)}40`,
      });
    }
  }

  // --- Livro de lançamentos (renda variável) -------------------------------------------------
  const ledger: LedgerColumn[] = EQUITY_CLASSES.map((classKey) => {
    const col = RENDA_VARIAVEL.columns[classKey];
    const entries = [];
    let lastUsed = RENDA_VARIAVEL.firstRow - 1;
    for (let r = RENDA_VARIAVEL.firstRow; r <= RENDA_VARIAVEL.lastRow; r++) {
      const t = cell(rv, r, col);
      const q = cell(rv, r, col + 1);
      const v = cell(rv, r, col + 2);
      if (!isEmpty(t) || !isEmpty(q) || !isEmpty(v)) lastUsed = r;
      const ticker = normTicker(t);
      if (!ticker) continue;
      entries.push({ row: r, ticker, quantity: parseNumber(q) ?? 0, cost: parseNumber(v) ?? 0 });
    }
    return { classKey, tickerCol: col, entries, nextRow: lastUsed + 1 };
  });

  // --- Preços e conferências na aba alocação --------------------------------------------------
  const priceByTicker = new Map<string, number>();
  const sheetQtyByTicker = new Map<string, { qty: number | null; row: number }>();
  let usdRate: number | null = null;
  for (const section of ALOCACAO.sections) {
    const titleRow = findRow(aloc, 2, (v) => text(v).toUpperCase() === section.title);
    if (titleRow === null) continue;
    const headerRow = findRow(aloc, 2, (v) => text(v).toUpperCase() === "ATIVO", titleRow + 1, titleRow + 4);
    if (headerRow === null) continue;
    for (let r = headerRow + 1; r <= headerRow + ALOCACAO.blockRows; r++) {
      const ticker = normTicker(cell(aloc, r, ALOCACAO.cols.ticker));
      const formulaC = cell(raw.alocacaoFormulas, r, ALOCACAO.cols.qty);
      const formulaIsLiteral = !isEmpty(formulaC) && !text(formulaC).startsWith("=");
      if (formulaIsLiteral) {
        issues.push({
          id: `formula-${r}`,
          severity: "erro",
          title: "Fórmula sobrescrita na alocação",
          detail: `alocação!C${r} tem o valor digitado "${text(formulaC)}" no lugar da fórmula SUMIF. ` +
            `A quantidade dessa linha não acompanha mais a renda variável. Restaure a fórmula copiando-a da linha de cima.`,
          where: `alocação!C${r}`,
        });
      }
      if (!ticker) continue;
      const price = parseNumber(cell(aloc, r, ALOCACAO.cols.price));
      if (price !== null && price > 0) priceByTicker.set(ticker, price);
      sheetQtyByTicker.set(ticker, { qty: parseNumber(cell(aloc, r, ALOCACAO.cols.qty)), row: r });
    }
    if (section.classKey === "internacional") {
      const dollarRow = findRow(aloc, 7, (v) => text(v) === "Dólar", headerRow, headerRow + ALOCACAO.blockRows + 4);
      if (dollarRow !== null) usdRate = parseNumber(cell(aloc, dollarRow, 8));
    }
  }

  // --- Metadados do app (preço-teto, ação, cotação) -----------------------------------------
  const metaGrid = raw.tabs[TAB.appRecomendacoes];
  const meta: RecommendationMeta[] = [];
  if (metaGrid) {
    for (let r = 2; r <= metaGrid.length; r++) {
      const ticker = normTicker(cell(metaGrid, r, 1));
      if (!ticker) continue;
      const action = text(cell(metaGrid, r, 4)).toLowerCase();
      const classKey = (EQUITY_CLASSES as readonly string[]).includes(text(cell(metaGrid, r, 2)))
        ? (text(cell(metaGrid, r, 2)) as EquityClass)
        : null;
      const price = parseNumber(cell(metaGrid, r, 5));
      meta.push({
        row: r,
        ticker,
        classKey,
        ceilingPrice: parseNumber(cell(metaGrid, r, 3)),
        action: (["comprar", "manter", "vender"].includes(action) ? action : "comprar") as RecommendationAction,
        price: price !== null && price > 0 ? price : null,
      });
      if (price !== null && price > 0 && !priceByTicker.has(ticker)) priceByTicker.set(ticker, price);
    }
  }

  // --- Posições (recalculadas a partir do livro) ---------------------------------------------
  const positions: Position[] = [];
  for (const col of ledger) {
    const byTicker = new Map<string, { qty: number; cost: number }>();
    for (const e of col.entries) {
      const acc = byTicker.get(e.ticker) ?? { qty: 0, cost: 0 };
      acc.qty += e.quantity;
      acc.cost += e.cost;
      byTicker.set(e.ticker, acc);
    }
    for (const [ticker, { qty, cost }] of byTicker) {
      const quantity = roundQty(qty);
      if (quantity < 0) {
        issues.push({
          id: `negativo-${ticker}`,
          severity: "erro",
          title: `Quantidade negativa de ${ticker}`,
          detail: `Os lançamentos de ${ticker} em renda variável somam ${quantity}. Confira vendas lançadas em dobro.`,
          where: "renda variável",
        });
      }
      if (quantity === 0) continue;
      const price = priceByTicker.get(ticker) ?? null;
      const weight = recommended.find((r) => r.classKey === col.classKey && r.ticker === ticker)?.weight ?? null;
      if (price === null) {
        issues.push({
          id: `preco-${ticker}`,
          severity: "alerta",
          title: `Sem cotação para ${ticker}`,
          detail: `A planilha não trouxe preço para ${ticker}. O valor da posição foi considerado pelo custo de aquisição.`,
          where: "alocação!G",
        });
      }
      const sheet = sheetQtyByTicker.get(ticker);
      if (sheet && sheet.qty !== null && Math.abs(sheet.qty - quantity) > 1e-6) {
        issues.push({
          id: `qtd-${ticker}`,
          severity: "erro",
          title: `Quantidade de ${ticker} diverge entre abas`,
          detail: `renda variável soma ${quantity}, mas alocação!C${sheet.row} mostra ${sheet.qty}. ` +
            `O app usa ${quantity} (livro de lançamentos).`,
          where: `alocação!C${sheet.row}`,
        });
      }
      positions.push({
        classKey: col.classKey,
        ticker,
        quantity,
        cost: roundCents(cost),
        averagePrice: quantity > 0 ? cost / quantity : null,
        price,
        value: roundCents(quantity * (price ?? (quantity > 0 ? cost / quantity : 0))),
        targetWeight: weight,
      });
    }
  }

  // --- Renda fixa ------------------------------------------------------------------------------
  const caixas = parseCaixas(rf, currentMonth, issues);

  // --- Classes ---------------------------------------------------------------------------------
  const classes: ClassRow[] = [];
  for (let r = ALOCACAO.classRows.first; r <= ALOCACAO.classRows.last; r++) {
    const key = classFromLabel(text(cell(aloc, r, 4)));
    if (!key) continue;
    const included = cell(aloc, r, 3) === true || text(cell(aloc, r, 3)).toUpperCase() === "TRUE";
    let value = 0;
    if (key === "rendaFixa") value = sum(caixas.flatMap((c) => c.titles.map((t) => t.marketValue)));
    else if (key !== "reserva") value = sum(positions.filter((p) => p.classKey === key).map((p) => p.value));
    const sheetValue = parseNumber(cell(aloc, r, 5));
    classes.push({
      key,
      label: CLASS_LABEL[key],
      included,
      targetPct: targetByClass.get(key) ?? 0,
      value: roundCents(value),
      sheetValue,
    });
    if (sheetValue !== null && Math.abs(sheetValue - value) > 1) {
      issues.push({
        id: `classe-${key}`,
        severity: "info",
        title: `${CLASS_LABEL[key]}: valor do app difere da planilha`,
        detail: `O app calcula ${fmt(value)} e alocação!E${r} mostra ${fmt(sheetValue)}. ` +
          `Diferenças comuns: cotação em atualização, fundos de investimento (não lidos pelo app) ou fórmulas sobrescritas.`,
        where: `alocação!E${r}`,
      });
    }
  }
  const reserva = classes.find((c) => c.key === "reserva");
  if (reserva && reserva.targetPct > 0) {
    issues.push({
      id: "reserva-nao-lida",
      severity: "alerta",
      title: "Reserva de oportunidade não é lida pelo app",
      detail: `O perfil tem meta de ${(reserva.targetPct * 100).toFixed(0)}% para reserva, mas o app ainda não lê essa seção.`,
    });
  }

  // --- Aporte e log ------------------------------------------------------------------------------
  const monthlyAporte = parseNumber(cell(aloc, ALOCACAO.aporteCell.row, ALOCACAO.aporteCell.col));
  const log = parseLog(raw.tabs[TAB.appLog]);

  return {
    readAt: now.toISOString(),
    profile,
    monthlyAporte,
    currentMonth,
    classes,
    positions,
    recommended,
    meta,
    ledger,
    caixas,
    log,
    issues,
    appTabs: { log: Boolean(raw.tabs[TAB.appLog]), recommendations: Boolean(metaGrid) },
    usdRate,
    formulaSeparator: formulaSeparatorFor(raw.locale),
  };
}

export function formulaSeparatorFor(locale: string | undefined): ";" | "," {
  if (!locale) return ";";
  const commaLocales = ["en", "ja", "zh", "ko", "th", "he", "hi"];
  return commaLocales.some((l) => locale.toLowerCase().startsWith(l)) ? "," : ";";
}

function parseCaixas(rf: Grid, currentMonth: number, issues: IntegrityIssue[]): CaixaSection[] {
  const sections: CaixaSection[] = [];
  let current: CaixaSection | null = null;
  for (let r = 1; r <= rf.length; r++) {
    const label = text(cell(rf, r, 2)).toUpperCase();
    const start = label.match(/^CAIXA\s+([1-4])\s+-/);
    if (start) {
      current = { caixa: Number(start[1]) as CaixaKey, titleRow: r, firstDataRow: r + 2, totalRow: -1, titles: [], freeRows: [] };
      continue;
    }
    if (!current) continue;
    if (label.startsWith("TOTAL CAIXA")) {
      current.totalRow = r;
      sections.push(current);
      const done = current.caixa === 4;
      current = null;
      if (done) break;
      continue;
    }
    if (r < current.firstDataRow) continue;
    const c = RENDA_FIXA.cols;
    const asset = text(cell(rf, r, c.asset));
    const invested = parseNumber(cell(rf, r, c.invested));
    const rowEmpty = [c.maturity, c.broker, c.asset, c.rate, c.invested].every((k) => isEmpty(cell(rf, r, k)));
    if (rowEmpty) {
      current.freeRows.push(r);
      continue;
    }
    if (typeof cell(rf, r, c.invested) === "string" && invested !== null) {
      issues.push({
        id: `texto-rf-${r}`,
        severity: "alerta",
        title: "Valor digitado como texto na renda fixa",
        detail: `renda fixa e reserva!G${r} está como texto ("${text(cell(rf, r, c.invested))}"). ` +
          `Somas da planilha podem ignorar esse valor. Digite só o número.`,
        where: `renda fixa e reserva!G${r}`,
      });
    }
    let marketValue: number | null = null;
    let valueMonth: number | null = null;
    for (let m = currentMonth; m >= 1; m--) {
      const v = parseNumber(cell(rf, r, RENDA_FIXA.monthCol(m)));
      if (v !== null && v > 0) {
        marketValue = v;
        valueMonth = m;
        break;
      }
    }
    if (valueMonth !== null && valueMonth < currentMonth) {
      issues.push({
        id: `rf-desatualizado-${r}`,
        severity: "info",
        title: `Valor de mercado desatualizado: ${asset || `linha ${r}`}`,
        detail: `O último valor de mercado é do mês ${valueMonth}. Atualize o valor do mês na aba Renda fixa.`,
        where: a1("renda fixa e reserva", r, RENDA_FIXA.monthCol(currentMonth)),
      });
    }
    current.titles.push({
      caixa: current.caixa,
      row: r,
      maturity: text(cell(rf, r, c.maturity)),
      broker: text(cell(rf, r, c.broker)),
      asset,
      rate: text(cell(rf, r, c.rate)),
      invested: invested ?? 0,
      marketValue: marketValue ?? invested ?? 0,
      valueMonth,
    });
  }
  if (sections.length !== 4) {
    throw new LayoutError(`Esperava 4 caixas em "renda fixa e reserva", encontrei ${sections.length}.`);
  }
  return sections;
}

function parseLog(grid: Grid | undefined): LogEntry[] {
  if (!grid) return [];
  const out: LogEntry[] = [];
  for (let r = 2; r <= grid.length; r++) {
    const opId = text(cell(grid, r, 1));
    if (!opId) continue;
    out.push({
      row: r,
      opId,
      timestamp: text(cell(grid, r, 2)),
      kind: text(cell(grid, r, 3)),
      summary: text(cell(grid, r, 4)),
      ranges: text(cell(grid, r, 5)),
      detail: text(cell(grid, r, 6)),
    });
  }
  return out.reverse();
}

function findRow(grid: Grid, col: number, pred: (v: Cell) => boolean, from = 1, to = grid.length): number | null {
  for (let r = from; r <= Math.min(to, grid.length); r++) if (pred(cell(grid, r, col))) return r;
  return null;
}

function roundQty(q: number): number {
  return Math.round(q * 1e8) / 1e8;
}

function fmt(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
