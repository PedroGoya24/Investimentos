const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pctFmt = new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const qtyFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 8 });

export const money = (v: number | null | undefined) => (v === null || v === undefined ? "—" : brl.format(v));
export const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : pctFmt.format(v));
export const qty = (v: number) => qtyFmt.format(v);
export const signedMoney = (v: number) => (v > 0 ? `+${brl.format(v)}` : brl.format(v));
export const pp = (v: number) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(1).replace(".", ",")} p.p.`;

export function dateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
}

/** ID de operação gerado no cliente (idempotência). */
export function newOpId(): string {
  const c = globalThis.crypto;
  return c?.randomUUID ? c.randomUUID() : `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
