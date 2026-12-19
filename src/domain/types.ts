export type Cell = string | number | boolean | null;
export type Grid = Cell[][];

/** Valores crus das abas lidas, a partir de A1 (grid[0][0] = A1). */
export interface RawWorkbook {
  tabs: Record<string, Grid>;
  /** Fórmulas da coluna A:C da aba `alocação` (para checar fórmulas sobrescritas). */
  alocacaoFormulas: Grid;
  /** Localidade da planilha (ex.: pt_BR). Define o separador de argumentos das fórmulas. */
  locale?: string;
}

export type EquityClass = "acoes" | "fiis" | "internacional" | "position" | "cripto";
export type ClassKey = EquityClass | "reserva" | "rendaFixa";
export type CaixaKey = 1 | 2 | 3 | 4;
export type RecommendationAction = "comprar" | "manter" | "vender";

export interface Position {
  classKey: EquityClass;
  ticker: string;
  quantity: number;
  /** Custo total de aquisição (soma dos lançamentos). */
  cost: number;
  averagePrice: number | null;
  price: number | null;
  value: number;
  /** Peso do papel dentro da classe, segundo `recomendações`. null = papel fora da recomendação. */
  targetWeight: number | null;
}

export interface RecommendedTicker {
  classKey: EquityClass;
  ticker: string;
  weight: number;
}

export interface RecommendationMeta {
  row: number;
  ticker: string;
  classKey: EquityClass | null;
  ceilingPrice: number | null;
  action: RecommendationAction;
  price: number | null;
}

export interface ClassRow {
  key: ClassKey;
  label: string;
  included: boolean;
  targetPct: number;
  /** Valor atual calculado pelo app. */
  value: number;
  /** Valor que a própria planilha mostra em `alocação!E`, para conferência. */
  sheetValue: number | null;
}

export interface FixedIncomeTitle {
  caixa: CaixaKey;
  row: number;
  maturity: string;
  broker: string;
  asset: string;
  rate: string;
  invested: number;
  marketValue: number;
  /** Mês (1-12) do valor de mercado usado, ou null quando veio do investido. */
  valueMonth: number | null;
}

export interface CaixaSection {
  caixa: CaixaKey;
  titleRow: number;
  firstDataRow: number;
  totalRow: number;
  titles: FixedIncomeTitle[];
  freeRows: number[];
}

export interface LedgerEntry {
  row: number;
  ticker: string;
  quantity: number;
  cost: number;
}

export interface LedgerColumn {
  classKey: EquityClass;
  /** Coluna do papel (B, F, J, N, R). */
  tickerCol: number;
  entries: LedgerEntry[];
  /** Próxima linha livre ao final do livro (append-only, preserva a ordem do UNIQUE). */
  nextRow: number;
}

export interface LogEntry {
  row: number;
  opId: string;
  timestamp: string;
  kind: string;
  summary: string;
  ranges: string;
  detail: string;
}

export type IssueSeverity = "erro" | "alerta" | "info";

export interface IntegrityIssue {
  id: string;
  severity: IssueSeverity;
  title: string;
  detail: string;
  where?: string;
}

export interface PortfolioSnapshot {
  readAt: string;
  profile: string;
  monthlyAporte: number | null;
  currentMonth: number;
  classes: ClassRow[];
  positions: Position[];
  recommended: RecommendedTicker[];
  meta: RecommendationMeta[];
  ledger: LedgerColumn[];
  caixas: CaixaSection[];
  log: LogEntry[];
  issues: IntegrityIssue[];
  appTabs: { log: boolean; recommendations: boolean };
  usdRate: number | null;
  /** Separador de argumentos para fórmulas escritas pelo app (";" em pt_BR, "," em en_US). */
  formulaSeparator: ";" | ",";
}
