import { CAIXA_SHARE, CAIXAS_COM_LIMITE, CLASS_LABEL, EQUITY_CLASSES, LIMITE_POR_TITULO } from "./layout";
import { alocarProporcional, floorCents, roundCents, sum } from "./math";
import type { CaixaKey, ClassKey, EquityClass, PortfolioSnapshot } from "./types";

export interface PlanOptions {
  aporte: number;
  /** Quantos títulos novos você pretende comprar em cada caixa com limite (padrão 1). */
  titlesPerCaixa?: Partial<Record<CaixaKey, number>>;
}

export interface ClassPlan {
  key: ClassKey;
  label: string;
  current: number;
  currentPct: number;
  targetPct: number;
  target: number;
  gap: number;
  executableGap: number;
  budget: number;
  spent: number;
  afterPct: number;
}

export interface OrderLine {
  classKey: EquityClass;
  ticker: string;
  quantity: number;
  price: number;
  total: number;
  currentQty: number;
  targetValue: number;
  currentValue: number;
}

export interface BlockedLine {
  classKey: EquityClass;
  ticker: string;
  reason: string;
}

export interface CaixaPlan {
  caixa: CaixaKey;
  share: number;
  current: number;
  target: number;
  gap: number;
  /** Teto de compra nesta caixa pela regra de 0,5% por título (null = sem limite). */
  cap: number | null;
  perTitleCap: number | null;
  titles: number;
  amount: number;
}

export interface SellSuggestion {
  classKey: EquityClass;
  ticker: string;
  quantity: number;
  value: number;
  reason: string;
}

export interface MonthlyPlan {
  aporte: number;
  invested: number;
  postTotal: number;
  classes: ClassPlan[];
  orders: OrderLine[];
  blocked: BlockedLine[];
  caixas: CaixaPlan[];
  sells: SellSuggestion[];
  /** Dinheiro que fica em conta por não ter destino dentro das regras. */
  leftover: number;
  leftoverReasons: string[];
}

export function buildPlan(snapshot: PortfolioSnapshot, options: PlanOptions): MonthlyPlan {
  const aporte = floorCents(Math.max(0, options.aporte || 0));
  const included = snapshot.classes.filter((c) => c.included);
  const invested = roundCents(sum(included.map((c) => c.value)));
  const postTotal = roundCents(invested + aporte);
  const leftoverReasons: string[] = [];

  // 1. Renda fixa: falta por caixa e teto executável.
  const rfClass = included.find((c) => c.key === "rendaFixa");
  const rfTarget = rfClass ? rfClass.targetPct * postTotal : 0;
  const perTitleCap = floorCents(postTotal * LIMITE_POR_TITULO);
  const caixas: CaixaPlan[] = ([1, 2, 3, 4] as CaixaKey[]).map((caixa) => {
    const section = snapshot.caixas.find((c) => c.caixa === caixa);
    const current = roundCents(sum(section?.titles.map((t) => t.marketValue) ?? []));
    const target = roundCents(rfTarget * CAIXA_SHARE[caixa]);
    const gap = floorCents(Math.max(0, target - current));
    const limited = CAIXAS_COM_LIMITE.includes(caixa);
    const titles = limited ? Math.max(0, Math.floor(options.titlesPerCaixa?.[caixa] ?? 1)) : 0;
    const cap = limited ? floorCents(perTitleCap * titles) : null;
    return { caixa, share: CAIXA_SHARE[caixa], current, target, gap, cap, perTitleCap: limited ? perTitleCap : null, titles, amount: 0 };
  });
  const rfExecutable = sum(caixas.map((c) => (c.cap === null ? c.gap : Math.min(c.gap, c.cap))));

  // 2. Falta por classe (renda fixa usa a falta executável — ADR-005).
  const classes: ClassPlan[] = included.map((c) => {
    const target = roundCents(c.targetPct * postTotal);
    const gap = floorCents(Math.max(0, target - c.value));
    const executableGap = c.key === "rendaFixa" ? floorCents(Math.min(gap, rfExecutable)) : c.key === "reserva" ? 0 : gap;
    return {
      key: c.key,
      label: c.label,
      current: c.value,
      currentPct: invested > 0 ? c.value / invested : 0,
      targetPct: c.targetPct,
      target,
      gap,
      executableGap,
      budget: 0,
      spent: 0,
      afterPct: 0,
    };
  });
  const rf = classes.find((c) => c.key === "rendaFixa");
  if (rf && rf.gap > rf.executableGap + 0.01) {
    leftoverReasons.push(
      `Renda fixa está ${fmt(rf.gap)} abaixo da meta, mas o limite de 0,5% por título (${fmt(perTitleCap)}) ` +
        `permite aplicar só ${fmt(rf.executableGap)} agora. Aumente o número de títulos por caixa para usar mais.`,
    );
  }

  const gaps = Object.fromEntries(classes.map((c) => [c.key, c.executableGap])) as Record<ClassKey, number>;
  const { alocado } = alocarProporcional(aporte, gaps);
  for (const c of classes) c.budget = alocado[c.key] ?? 0;

  // 3. Renda fixa: divide o orçamento entre as caixas, proporcional à falta executável de cada uma.
  if (rf && rf.budget > 0) {
    const caixaGaps = Object.fromEntries(
      caixas.map((c) => [String(c.caixa), c.cap === null ? c.gap : Math.min(c.gap, c.cap)]),
    ) as Record<string, number>;
    const split = alocarProporcional(rf.budget, caixaGaps);
    for (const c of caixas) c.amount = split.alocado[String(c.caixa)] ?? 0;
    rf.spent = roundCents(sum(caixas.map((c) => c.amount)));
  }

  // 4. Renda variável: ordens em unidades inteiras (ADR-006).
  const orders: OrderLine[] = [];
  const blocked: BlockedLine[] = [];
  for (const classKey of EQUITY_CLASSES) {
    const cp = classes.find((c) => c.key === classKey);
    if (!cp) continue;
    const result = planEquityClass(snapshot, classKey, cp.target, cp.budget);
    orders.push(...result.orders);
    blocked.push(...result.blocked);
    cp.spent = roundCents(sum(result.orders.map((o) => o.total)));
    if (cp.budget - cp.spent >= 0.01 && cp.budget > 0) {
      leftoverReasons.push(
        `${cp.label}: ${fmt(cp.budget - cp.spent)} não viraram ordem (troco menor que o preço de uma unidade, ` +
          `papel acima do teto ou sem cotação).`,
      );
    }
  }

  const spent = sum(classes.map((c) => c.spent));
  const leftover = floorCents(aporte - spent);
  if (sum(classes.map((c) => c.executableGap)) < aporte - 0.01) {
    leftoverReasons.unshift("O aporte é maior do que tudo o que dá para aplicar agora dentro das regras. O restante fica em caixa para o próximo mês.");
  }
  for (const c of classes) {
    const after = c.current + c.spent;
    c.afterPct = postTotal > 0 ? after / (invested + spent) : 0;
  }

  return {
    aporte,
    invested,
    postTotal,
    classes,
    orders,
    blocked,
    caixas,
    sells: suggestSells(snapshot),
    leftover: Math.max(0, leftover),
    leftoverReasons,
  };
}

function planEquityClass(
  snapshot: PortfolioSnapshot,
  classKey: EquityClass,
  classTarget: number,
  budget: number,
): { orders: OrderLine[]; blocked: BlockedLine[] } {
  const blocked: BlockedLine[] = [];
  const candidates: { ticker: string; price: number; gap: number; target: number; value: number; qty: number }[] = [];
  for (const rec of snapshot.recommended.filter((r) => r.classKey === classKey)) {
    const position = snapshot.positions.find((p) => p.classKey === classKey && p.ticker === rec.ticker);
    const meta = snapshot.meta.find((m) => m.ticker === rec.ticker);
    const price = position?.price ?? meta?.price ?? null;
    const value = position?.value ?? 0;
    const target = rec.weight * classTarget;
    const gap = target - value;
    if (gap <= 0.01) continue;
    if (meta?.action === "vender") {
      blocked.push({ classKey, ticker: rec.ticker, reason: "Marcado para venda: não comprar." });
      continue;
    }
    if (meta?.action === "manter") {
      blocked.push({ classKey, ticker: rec.ticker, reason: "Marcado como manter: sem novas compras." });
      continue;
    }
    if (price === null) {
      blocked.push({ classKey, ticker: rec.ticker, reason: "Sem cotação. Inicialize as abas do app para buscar o preço." });
      continue;
    }
    if (meta?.ceilingPrice && price > meta.ceilingPrice) {
      blocked.push({
        classKey,
        ticker: rec.ticker,
        reason: `Preço ${fmt(price)} acima do teto ${fmt(meta.ceilingPrice)}: aguardar.`,
      });
      continue;
    }
    candidates.push({ ticker: rec.ticker, price, gap, target, value, qty: position?.quantity ?? 0 });
  }

  const units = new Map<string, number>();
  let remaining = budget;
  if (budget > 0 && candidates.length) {
    const share = alocarProporcional(budget, Object.fromEntries(candidates.map((c) => [c.ticker, c.gap])));
    for (const c of candidates) {
      const n = Math.floor((share.alocado[c.ticker] + 1e-9) / c.price);
      if (n > 0) {
        units.set(c.ticker, n);
        remaining -= n * c.price;
      }
    }
    // Troco: compra 1 unidade por vez do papel com maior falta restante que ainda caiba.
    for (;;) {
      const next = candidates
        .map((c) => ({ c, left: c.gap - (units.get(c.ticker) ?? 0) * c.price }))
        .filter(({ c, left }) => left > 0 && c.price <= remaining + 1e-9)
        .sort((a, b) => b.left - a.left)[0];
      if (!next) break;
      units.set(next.c.ticker, (units.get(next.c.ticker) ?? 0) + 1);
      remaining -= next.c.price;
    }
  }

  const orders: OrderLine[] = candidates
    .filter((c) => (units.get(c.ticker) ?? 0) > 0)
    .map((c) => {
      const quantity = units.get(c.ticker) ?? 0;
      return {
        classKey,
        ticker: c.ticker,
        quantity,
        price: c.price,
        total: roundCents(quantity * c.price),
        currentQty: c.qty,
        targetValue: roundCents(c.target),
        currentValue: c.value,
      };
    })
    .sort((a, b) => b.total - a.total);
  return { orders, blocked };
}

export function suggestSells(snapshot: PortfolioSnapshot): SellSuggestion[] {
  const out: SellSuggestion[] = [];
  for (const p of snapshot.positions) {
    if (p.quantity <= 0) continue;
    const meta = snapshot.meta.find((m) => m.ticker === p.ticker);
    if (meta?.action === "vender") {
      out.push({ classKey: p.classKey, ticker: p.ticker, quantity: p.quantity, value: p.value, reason: "Marcado para venda no relatório." });
    } else if (p.targetWeight === null) {
      out.push({
        classKey: p.classKey,
        ticker: p.ticker,
        quantity: p.quantity,
        value: p.value,
        reason: `Fora da lista de recomendações de ${CLASS_LABEL[p.classKey]}.`,
      });
    }
  }
  return out;
}

function fmt(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export interface ExecutedItem {
  opId: string;
  kind: "compra" | "renda_fixa_novo";
  label: string;
  amount: number;
  timestamp: string;
}

/**
 * O que já foi aplicado no mês corrente, segundo o app_log (compras e novos títulos de renda fixa).
 * O plano usa `aporte − executado` para não sugerir de novo o que já foi comprado.
 */
export function executedThisMonth(snapshot: PortfolioSnapshot, now = new Date(snapshot.readAt)): { total: number; items: ExecutedItem[] } {
  const ym = monthKey(now);
  const items: ExecutedItem[] = [];
  for (const entry of snapshot.log) {
    if (entry.kind !== "compra" && entry.kind !== "renda_fixa_novo") continue;
    const at = new Date(entry.timestamp);
    if (Number.isNaN(at.getTime()) || monthKey(at) !== ym) continue;
    let detail: Record<string, unknown> = {};
    try {
      detail = JSON.parse(entry.detail) as Record<string, unknown>;
    } catch {
      continue;
    }
    const amount = Number(entry.kind === "compra" ? detail.total : detail.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    items.push({
      opId: entry.opId,
      kind: entry.kind,
      label: entry.kind === "compra" ? String(detail.ticker ?? "") : `Caixa ${String(detail.caixa ?? "")}`,
      amount,
      timestamp: entry.timestamp,
    });
  }
  return { total: roundCents(sum(items.map((i) => i.amount))), items };
}

function monthKey(d: Date): string {
  const local = new Date(d.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  return `${local.getFullYear()}-${local.getMonth() + 1}`;
}
