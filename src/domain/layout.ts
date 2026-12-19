// Mapa do layout da planilha "Plena 2026". Toda coordenada usada pelo app está aqui.
import type { CaixaKey, ClassKey, EquityClass } from "./types";

export const TAB = {
  alocacao: "alocação",
  rendaVariavel: "renda variável",
  rendaFixa: "renda fixa e reserva",
  recomendacoes: "recomendações",
  appLog: "app_log",
  appRecomendacoes: "app_recomendacoes",
} as const;

/** Intervalos lidos (todos a partir de A1, para os índices baterem com a planilha). */
export const READ_RANGES = {
  [TAB.alocacao]: "A1:P200",
  [TAB.rendaVariavel]: "A1:T402",
  [TAB.rendaFixa]: "A1:T90",
  [TAB.recomendacoes]: "A1:T40",
  [TAB.appLog]: "A1:G2000",
  [TAB.appRecomendacoes]: "A1:F300",
} as const;

export const EQUITY_CLASSES: readonly EquityClass[] = ["acoes", "fiis", "internacional", "position", "cripto"];

export const CLASS_LABEL: Record<ClassKey, string> = {
  acoes: "Ações",
  fiis: "FIIs",
  internacional: "Internacional",
  position: "Position",
  cripto: "Cripto",
  reserva: "Reserva",
  rendaFixa: "Renda fixa",
};

/** Rótulos da coluna D (alocação) e B (recomendações) → classe. */
export function classFromLabel(label: string): ClassKey | null {
  const s = label.trim().toLowerCase();
  if (s.startsWith("ações") || s.startsWith("acoes")) return "acoes";
  if (s.startsWith("fii")) return "fiis";
  if (s.startsWith("internacional")) return "internacional";
  if (s.startsWith("postion") || s.startsWith("position")) return "position";
  if (s.startsWith("reserva")) return "reserva";
  if (s.startsWith("cripto")) return "cripto";
  if (s.startsWith("renda fixa")) return "rendaFixa";
  return null;
}

export const ALOCACAO = {
  profileCell: { row: 2, col: 6 }, // F2
  classRows: { first: 4, last: 11 }, // C:included D:label E:valor F:% objetivo
  aporteCell: { row: 14, col: 7 }, // G14 (entrada verde)
  /** Títulos de seção na coluna B e a classe correspondente. */
  sections: [
    { title: "AÇÕES", classKey: "acoes" },
    { title: "FIIS", classKey: "fiis" },
    { title: "INTERNACIONAL", classKey: "internacional" },
    { title: "POSITION", classKey: "position" },
    { title: "CRIPTOMOEDAS", classKey: "cripto" },
  ] as { title: string; classKey: EquityClass }[],
  /** Cada bloco tem 25 linhas de papéis entre o cabeçalho "ATIVO" e a linha de total. */
  blockRows: 25,
  cols: { ticker: 2, qty: 3, price: 7 }, // B, C, G
} as const;

export const RENDA_VARIAVEL = {
  headerRow: 5,
  firstRow: 6,
  lastRow: 402,
  /** Colunas (papel, quantidade, R$ total) por classe. */
  columns: {
    acoes: 2, // B C D
    fiis: 6, // F G H
    internacional: 10, // J K L
    position: 14, // N O P
    cripto: 18, // R S T
  } as Record<EquityClass, number>,
} as const;

export const RECOMENDACOES = {
  profileHeaderRow: 15, // C15:I15 = nomes dos perfis
  profileCols: { first: 3, last: 9 },
  classRows: { first: 16, last: 22 }, // B = rótulo da classe
  tickerRows: { first: 15, last: 40 },
  /** Coluna do papel por classe; o peso fica na coluna seguinte. */
  tickerCols: { acoes: 11, fiis: 13, internacional: 15, position: 17, cripto: 19 } as Record<EquityClass, number>,
} as const;

export const RENDA_FIXA = {
  monthHeaderRow: 1,
  /** Coluna do mês m (1-12): I=janeiro ... T=dezembro. H = dezembro do ano anterior. */
  monthCol: (month: number) => 8 + month,
  cols: { maturity: 2, broker: 3, asset: 4, rate: 5, coupons: 6, invested: 7 }, // B..G
} as const;

export const CAIXA_SHARE: Record<CaixaKey, number> = { 1: 0.33, 2: 0.33, 3: 0.2, 4: 0.14 };
export const CAIXA_LABEL: Record<CaixaKey, string> = {
  1: "Caixa 1 · Títulos públicos",
  2: "Caixa 2 · Privados curtos (3 a 7 anos)",
  3: "Caixa 3 · Privados médio/longo (> 7 anos)",
  4: "Caixa 4 · Vencimentos curtos (< 3 anos)",
};
/** Limite de compra por título nas caixas 2, 3 e 4, como fração do patrimônio total. */
export const LIMITE_POR_TITULO = 0.005;
export const CAIXAS_COM_LIMITE: readonly CaixaKey[] = [2, 3, 4];

export const APP_LOG_HEADER = ["op_id", "data_hora", "tipo", "resumo", "intervalos", "detalhe"];
export const APP_REC_HEADER = ["papel", "classe", "preco_teto", "acao", "preco_atual", "atualizado_em"];

export const MONTHS_PT = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
