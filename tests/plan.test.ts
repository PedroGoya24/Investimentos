import { describe, expect, it } from "vitest";
import { buildPlan, executedThisMonth } from "@/domain/plan";
import { parseWorkbook } from "@/domain/parse";
import { buildDemoWorkbook } from "@/fixtures/demo-workbook";
import { sum } from "@/domain/math";

const NOW = new Date("2026-12-19T12:00:00-03:00");
const snap = parseWorkbook(buildDemoWorkbook({ month: 12, withDefects: false }), { now: NOW });

describe("buildPlan", () => {
  const plan = buildPlan(snap, { aporte: 2000 });

  it("patrimônio pós-aporte = investido + aporte", () => {
    expect(plan.postTotal).toBeCloseTo(plan.invested + 2000, 2);
  });

  it("nunca gasta mais que o aporte e fecha a conta com a sobra", () => {
    const spent = sum(plan.orders.map((o) => o.total)) + sum(plan.caixas.map((c) => c.amount));
    expect(spent).toBeLessThanOrEqual(2000 + 1e-6);
    expect(spent + plan.leftover).toBeCloseTo(2000, 1);
  });

  it("classe acima da meta não recebe aporte", () => {
    const inter = plan.classes.find((c) => c.key === "internacional")!;
    expect(inter.current).toBeGreaterThan(inter.target);
    expect(inter.budget).toBe(0);
    expect(plan.orders.some((o) => o.classKey === "internacional")).toBe(false);
  });

  it("aplica o limite de 0,5% por título nas caixas 2, 3 e 4 antes de dividir (ADR-005)", () => {
    for (const c of plan.caixas.filter((c) => c.caixa !== 1)) {
      expect(c.amount).toBeLessThanOrEqual((c.cap ?? 0) + 1e-6);
    }
    const rf = plan.classes.find((c) => c.key === "rendaFixa")!;
    expect(rf.executableGap).toBeLessThan(rf.gap);
    // A renda fixa recebe só o executável; FIIs (abaixo da meta) recebem a sua falta inteira.
    expect(rf.budget).toBeCloseTo(rf.executableGap, 2);
    const fiis = plan.classes.find((c) => c.key === "fiis")!;
    expect(fiis.budget).toBeCloseTo(fiis.gap, 2);
    expect(plan.leftover).toBeGreaterThan(0);
    expect(plan.leftoverReasons.join(" ")).toMatch(/0,5%/);
  });

  it("mais títulos por caixa liberam mais renda fixa", () => {
    const more = buildPlan(snap, { aporte: 2000, titlesPerCaixa: { 2: 3, 3: 3, 4: 3 } });
    const rfA = plan.classes.find((c) => c.key === "rendaFixa")!.executableGap;
    const rfB = more.classes.find((c) => c.key === "rendaFixa")!.executableGap;
    expect(rfB).toBeGreaterThan(rfA);
  });

  it("compra só unidades inteiras e não passa do orçamento da classe", () => {
    for (const o of plan.orders) expect(Number.isInteger(o.quantity)).toBe(true);
    for (const c of plan.classes) expect(c.spent).toBeLessThanOrEqual(c.budget + 1e-6);
  });

  it("respeita preço-teto e marcação de venda", () => {
    expect(plan.orders.some((o) => o.ticker === "SUZB3")).toBe(false);
    expect(plan.blocked.find((b) => b.ticker === "SUZB3")?.reason).toMatch(/teto/);
    expect(plan.orders.some((o) => o.ticker === "CAML3")).toBe(false);
    expect(plan.sells.map((s) => s.ticker)).toContain("CAML3");
  });

  it("aporte zero gera plano vazio sem erro", () => {
    const zero = buildPlan(snap, { aporte: 0 });
    expect(zero.orders).toEqual([]);
    expect(zero.leftover).toBe(0);
  });

  it("aporte muito grande completa as metas e deixa o resto em caixa com explicação", () => {
    const big = buildPlan(snap, { aporte: 100000 });
    expect(big.leftover).toBeGreaterThan(0);
    expect(big.leftoverReasons.join(" ")).toMatch(/caixa|limite/);
  });
});

describe("executedThisMonth", () => {
  it("soma compras e aplicações do mês corrente e ignora outros meses e tipos", () => {
    const base = parseWorkbook(buildDemoWorkbook({ month: 12, withDefects: false }), { now: NOW });
    const snapshot = {
      ...base,
      log: [
        { row: 3, opId: "a", timestamp: "2026-12-10T15:00:00.000Z", kind: "compra", summary: "", ranges: "", detail: JSON.stringify({ ticker: "SBSP3", total: 376.2 }) },
        { row: 4, opId: "b", timestamp: "2026-12-11T15:00:00.000Z", kind: "renda_fixa_novo", summary: "", ranges: "", detail: JSON.stringify({ caixa: 1, amount: 800 }) },
        { row: 5, opId: "c", timestamp: "2026-11-30T15:00:00.000Z", kind: "compra", summary: "", ranges: "", detail: JSON.stringify({ ticker: "X", total: 999 }) },
        { row: 6, opId: "d", timestamp: "2026-12-12T15:00:00.000Z", kind: "venda", summary: "", ranges: "", detail: JSON.stringify({ proceeds: 50 }) },
        { row: 7, opId: "e", timestamp: "2026-12-12T15:00:00.000Z", kind: "compra", summary: "", ranges: "", detail: "json quebrado" },
      ],
    };
    const r = executedThisMonth(snapshot);
    expect(r.total).toBe(1176.2);
    expect(r.items.map((i) => i.label)).toEqual(["SBSP3", "Caixa 1"]);
  });
});
