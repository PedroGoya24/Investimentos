/** Arredonda para baixo em centavos, para nunca alocar mais do que o disponível. */
export function floorCents(value: number): number {
  return Math.floor(value * 100 + 1e-7) / 100;
}

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function sum(values: readonly number[]): number {
  return values.reduce((s, v) => s + v, 0);
}

/**
 * Distribui `valor` entre destinos proporcionalmente à falta de cada um, sem passar da falta.
 * Se o valor cobre todas as faltas, cada destino recebe a falta inteira e o resto vira sobra.
 */
export function alocarProporcional<K extends string>(
  valor: number,
  faltas: Record<K, number>,
): { alocado: Record<K, number>; sobra: number } {
  const chaves = Object.keys(faltas) as K[];
  const total = sum(chaves.map((k) => Math.max(0, faltas[k])));
  const alocado = {} as Record<K, number>;
  if (total <= 0 || valor <= 0) {
    for (const k of chaves) alocado[k] = 0;
    return { alocado, sobra: floorCents(Math.max(0, valor)) };
  }
  if (valor >= total) {
    for (const k of chaves) alocado[k] = floorCents(Math.max(0, faltas[k]));
    return { alocado, sobra: floorCents(valor - sum(chaves.map((k) => alocado[k]))) };
  }
  for (const k of chaves) alocado[k] = floorCents((valor * Math.max(0, faltas[k])) / total);
  return { alocado, sobra: floorCents(valor - sum(chaves.map((k) => alocado[k]))) };
}

/** Converte valores da planilha (número ou texto em formato brasileiro, ex.: "R$ 1.234,56", "35%") em número. */
export function parseNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.startsWith("#")) return null;
  const isPercent = raw.endsWith("%");
  let s = raw.replace(/R\$|US\$|\s|%/g, "");
  const negative = s.startsWith("-") || (s.startsWith("(") && s.endsWith(")"));
  s = s.replace(/[-()]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d*\.?\d+$/.test(s)) return null;
  let n = Number(s);
  if (negative) n = -n;
  return isPercent ? n / 100 : n;
}
