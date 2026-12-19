// Planilha sintética com o MESMO layout da "Plena 2026", mas valores fictícios.
// Usada no modo demonstração e nos testes. Não contém dados reais da carteira.
import { TAB } from "@/domain/layout";
import type { Cell, Grid, RawWorkbook } from "@/domain/types";

type Holding = [ticker: string, qty: number, avgPrice: number, price: number];

const ACOES: Holding[] = [
  ["ABCB4", 20, 24.0, 23.1],
  ["BBSE3", 12, 34.5, 35.9],
  ["CXSE3", 25, 17.2, 18.7],
  ["GOAU4", 45, 10.5, 10.9],
  ["ITSA4", 40, 12.9, 12.7],
  ["CAML3", 90, 5.8, 5.2],
  ["MULT3", 15, 29.0, 27.5],
  ["TAEE4", 38, 13.1, 12.95],
  ["WEGE3", 6, 43.0, 47.3],
];
const FIIS: Holding[] = [
  ["HGRU11", 2, 129.0, 111.0],
  ["LVBI11", 3, 108.0, 102.5],
  ["XPML11", 3, 107.0, 85.0],
  ["AFHI11", 4, 96.0, 91.0],
  ["PCIP11", 4, 84.0, 64.0],
];
const INTER: Holding[] = [
  ["A1MT34", 1, 228.0, 182.0],
  ["COCA34", 5, 66.8, 89.0],
  ["BOAC34", 6, 65.0, 66.4],
  ["MSFT34", 4, 93.0, 107.3],
  ["SNEC34", 3, 110.0, 147.0],
  ["GOGL34", 2, 161.0, 134.0],
];

/** Cotações dos papéis recomendados que ainda não estão na carteira (vêm da aba app_recomendacoes). */
export const DEMO_EXTRA_PRICES: Record<string, number> = { SBSP3: 125.4, SUZB3: 52.1, TRXF11: 99.8 };

function grid(rows: number, cols: number): Grid {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => null as Cell));
}

function put(g: Grid, row: number, col: number, v: Cell) {
  g[row - 1][col - 1] = v;
}

const PROFILES = ["Nível 1", "Nível 2", "< de 100k", "C", "M1", "M2", "PLENA"];
const CLASS_TARGETS: [string, number[]][] = [
  ["Ações", [0.34, 0.34, 0.35, 0.34, 0.35, 0.35, 0.35]],
  ["FII", [0.2, 0.2, 0.15, 0.18, 0.18, 0.18, 0.18]],
  ["Internacional", [0.16, 0.16, 0.15, 0.16, 0.16, 0.16, 0.16]],
  ["Postion Trade", [0, 0, 0, 0, 0, 0.05, 0.05]],
  ["Reserva ", [0.08, 0.08, 0, 0.08, 0.09, 0.08, 0.08]],
  ["Renda Fixa", [0.22, 0.19, 0.35, 0.24, 0.22, 0.18, 0.15]],
  ["Criptomoedas", [0, 0.03, 0, 0, 0, 0, 0.03]],
];
const REC_ACOES: [string, number][] = [
  ["TAEE4", 0.1], ["SBSP3", 0.1], ["CXSE3", 0.075], ["BBSE3", 0.075], ["ITSA4", 0.1], ["ABCB4", 0.1],
  ["MULT3", 0.1], ["CAML3", 0.1], ["SUZB3", 0.1], ["WEGE3", 0.05], ["GOAU4", 0.1],
];
const REC_FIIS: [string, number][] = [
  ["HGRU11", 0.1625], ["LVBI11", 0.1625], ["XPML11", 0.1625], ["TRXF11", 0.1625], ["AFHI11", 0.175], ["PCIP11", 0.175],
];
const REC_INTER: [string, number][] = [
  ["A1MT34", 0.1666], ["COCA34", 0.1667], ["BOAC34", 0.1667], ["MSFT34", 0.1667], ["SNEC34", 0.1666], ["GOGL34", 0.1667],
];

export interface DemoOptions {
  /** Mês atual (1-12) para posicionar o valor de mercado da renda fixa. */
  month?: number;
  /** Reproduz os defeitos encontrados na planilha-base (fórmula sobrescrita, valor em texto). */
  withDefects?: boolean;
  aporte?: number;
}

export function buildDemoWorkbook(opts: DemoOptions = {}): RawWorkbook {
  const month = opts.month ?? new Date().getMonth() + 1;
  const withDefects = opts.withDefects ?? true;

  // --- renda variável (livro de lançamentos) ---
  const rv = grid(402, 20);
  put(rv, 4, 2, "AÇÕES"); put(rv, 4, 6, "FIIs"); put(rv, 4, 10, "INTERNACIONAL");
  for (const c of [2, 6, 10, 14, 18]) { put(rv, 5, c, "PAPEL"); put(rv, 5, c + 1, "QUANTIDADE"); put(rv, 5, c + 2, "R$ TOTAL"); }
  const fill = (list: Holding[], col: number) =>
    list.forEach(([t, q, avg], i) => { put(rv, 6 + i, col, t); put(rv, 6 + i, col + 1, q); put(rv, 6 + i, col + 2, round(q * avg)); });
  fill(ACOES, 2); fill(FIIS, 6); fill(INTER, 10);

  // --- alocação ---
  const al = grid(200, 16);
  const fx = grid(200, 3);
  put(al, 2, 3, "Selecione seu Perfil de Carteira →"); put(al, 2, 6, "< de 100k");
  const header = ["INCLUIR", "CARTEIRA", "R$ ATUAL", "% OBJETIVO"];
  header.forEach((h, i) => put(al, 3, 3 + i, h));
  const value = (list: Holding[]) => round(list.reduce((s, [, q, , p]) => s + q * p, 0));
  const rfValue = 500;
  const classRows: [string, boolean, number | null, number][] = [
    ["Ações", true, value(ACOES), 0.35], ["FII", true, value(FIIS), 0.15], ["Internacional", true, value(INTER), 0.15],
    ["Postion Trade", true, 0, 0], ["Reserva ", true, 0, 0], ["Criptomoedas", true, 0, 0],
    ["Renda Fixa", true, rfValue, 0.35], ["Swing trade", false, 0, 0],
  ];
  classRows.forEach(([label, inc, v, t], i) => { put(al, 4 + i, 3, inc); put(al, 4 + i, 4, label); put(al, 4 + i, 5, v); put(al, 4 + i, 6, t); });
  put(al, 14, 5, "Aporte"); put(al, 14, 7, opts.aporte ?? 2000);

  const section = (title: string, titleRow: number, list: Holding[]) => {
    put(al, titleRow, 2, title);
    const headerRow = titleRow + 2;
    ["ATIVO", "QT ATUAL", "PM", "R$ AQUISIÇÃO", "%OBJETIVO", "R$ ATUAL"].forEach((h, i) => put(al, headerRow, 2 + i, h));
    for (let r = headerRow + 1; r <= headerRow + 25; r++) put(fx, r, 3, `=IF(B${r}>0;SUMIF('renda variável'!B:B;B${r};'renda variável'!C:C);"")`);
    list.forEach(([t, q, avg, p], i) => {
      const r = headerRow + 1 + i;
      put(al, r, 2, t); put(al, r, 3, q); put(al, r, 4, avg); put(al, r, 5, round(q * avg)); put(al, r, 7, p);
    });
    return headerRow;
  };
  const acoesHeader = section("AÇÕES", 16, ACOES);
  section("FIIs", 48, FIIS);
  const interHeader = section("INTERNACIONAL", 81, INTER);
  put(al, interHeader + 28, 7, "Dólar"); put(al, interHeader + 28, 8, 5.68);
  section("POSITION", 113, []);
  section("CRIPTOMOEDAS", 145, []);

  if (withDefects) {
    // Defeito real da planilha-base: zero digitado por cima da fórmula SUMIF do GOAU4.
    const goauRow = acoesHeader + 1 + ACOES.findIndex(([t]) => t === "GOAU4");
    put(fx, goauRow, 3, 0);
    put(al, goauRow, 3, 0);
  }

  // --- renda fixa e reserva ---
  const rf = grid(90, 20);
  const months = ["dez. 25", "JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
  months.forEach((m, i) => put(rf, 1, 8 + i, m));
  put(rf, 2, 2, "RENDA FIXA (Atualize o preço de mercado de cada título conforme saldo na carretora)");
  const caixa = (n: number, titleRow: number, totalRow: number, label: string) => {
    put(rf, titleRow, 2, `CAIXA ${n} - ${label}`);
    ["Ano Vencimento", "Corretora", "Ativo", "Taxa contratada", "Meses de cupons", "R$ Investido "].forEach((h, i) => put(rf, titleRow + 1, 2 + i, h));
    put(rf, totalRow, 2, n === 3 || n === 4 ? `TOTAL CAIXA ${n}` : `TOTAL CAIXA ${n} `);
  };
  caixa(1, 4, 13, "TÍTULOS PÚBLICOS COM CUPONS (33%)");
  caixa(2, 15, 24, "TÍTULOS DE CURTO PRAZO - entre 3 e 7 anos (33%)");
  caixa(3, 26, 36, "TÍTULOS DE MÉDIO / LONGO PRAZO - > 7 anos (20%)");
  caixa(4, 38, 47, "VENCIMENTOS DE CURTO PRAZO - < 3 anos (14%)");
  put(rf, 40, 2, "2028"); put(rf, 40, 3, "Nu Investimentos S.A"); put(rf, 40, 4, "CDB Nubank - liquidez diária"); put(rf, 40, 5, "100% CDI");
  put(rf, 40, 7, withDefects ? "R$500" : 500);
  const prev = Math.max(1, month - 1);
  put(rf, 40, 8 + prev, 505.2);
  // Resumo repetido abaixo das caixas (existe na planilha real e não pode confundir o parser).
  ["TOTAL CAIXA 1", "TOTAL CAIXA 2", "TOTAL CAIXA 3", "TOTAL CAIXA 4", "TOTAL RENDA FIXA"].forEach((t, i) => put(rf, 49 + i, 2, t));

  // --- recomendações ---
  const rec = grid(40, 20);
  put(rec, 14, 2, "CLASSE"); put(rec, 14, 3, "USUFRUTO"); put(rec, 14, 5, "ACUMULAÇÃO");
  PROFILES.forEach((p, i) => put(rec, 15, 3 + i, p));
  CLASS_TARGETS.forEach(([label, ts], i) => { put(rec, 16 + i, 2, label); ts.forEach((t, j) => put(rec, 16 + i, 3 + j, t)); });
  const list = (items: [string, number][], col: number) => items.forEach(([t, w], i) => { put(rec, 15 + i, col, t); put(rec, 15 + i, col + 1, w); });
  list(REC_ACOES, 11); list(REC_FIIS, 13); list(REC_INTER, 15);

  // --- abas do app ---
  const recApp = grid(1, 6);
  recApp[0] = ["papel", "classe", "preco_teto", "acao", "preco_atual", "atualizado_em"];
  const metaRows: Cell[][] = [
    ["SBSP3", "acoes", 130, "comprar", DEMO_EXTRA_PRICES.SBSP3, "2026-12-01T12:00:00.000Z"],
    ["SUZB3", "acoes", 50, "comprar", DEMO_EXTRA_PRICES.SUZB3, "2026-12-01T12:00:00.000Z"],
    ["TRXF11", "fiis", 105, "comprar", DEMO_EXTRA_PRICES.TRXF11, "2026-12-01T12:00:00.000Z"],
    ["CAML3", "acoes", null, "vender", 5.2, "2026-12-01T12:00:00.000Z"],
  ];
  recApp.push(...metaRows);
  const log: Grid = [
    ["op_id", "data_hora", "tipo", "resumo", "intervalos", "detalhe"],
    ["demo-00000001", "2026-12-01T12:00:00.000Z", "aporte_mes", "Aporte do mês definido em R$ 2.000,00", "'alocação'!G14", "{}"],
  ];

  return {
    tabs: {
      [TAB.alocacao]: al,
      [TAB.rendaVariavel]: rv,
      [TAB.rendaFixa]: rf,
      [TAB.recomendacoes]: rec,
      [TAB.appRecomendacoes]: recApp,
      [TAB.appLog]: log,
    },
    alocacaoFormulas: fx,
    locale: "pt_BR",
  };
}

function round(v: number) {
  return Math.round(v * 100) / 100;
}
