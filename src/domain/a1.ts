// Utilitários de notação A1. Linhas e colunas são 1-based, como na planilha.

export function colToIndex(col: string): number {
  let n = 0;
  for (const ch of col.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

export function indexToCol(index: number): string {
  let s = "";
  let n = index;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function quoteTab(tab: string): string {
  return `'${tab.replace(/'/g, "''")}'`;
}

export function a1(tab: string, row: number, col: number, row2?: number, col2?: number): string {
  const start = `${indexToCol(col)}${row}`;
  if (row2 === undefined || col2 === undefined) return `${quoteTab(tab)}!${start}`;
  return `${quoteTab(tab)}!${start}:${indexToCol(col2)}${row2}`;
}

export interface ParsedRange {
  tab: string;
  row1: number;
  col1: number;
  row2: number;
  col2: number;
}

export function parseRange(range: string): ParsedRange {
  const m = range.match(/^(?:'((?:[^']|'')+)'|([^!]+))!([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/i);
  if (!m) throw new Error(`Intervalo A1 inválido: ${range}`);
  const tab = (m[1] ?? m[2]).replace(/''/g, "'");
  const col1 = colToIndex(m[3]);
  const row1 = Number(m[4]);
  const col2 = m[5] ? colToIndex(m[5]) : col1;
  const row2 = m[6] ? Number(m[6]) : row1;
  return { tab, row1, col1, row2, col2 };
}
