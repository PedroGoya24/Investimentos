import { describe, expect, it } from "vitest";
import { LayoutError, parseWorkbook } from "@/domain/parse";
import { TAB } from "@/domain/layout";
import { buildDemoWorkbook } from "@/fixtures/demo-workbook";

const NOW = new Date("2026-12-19T12:00:00-03:00");

describe("parseWorkbook", () => {
  const snap = parseWorkbook(buildDemoWorkbook({ month: 12 }), { now: NOW });

  it("lê o perfil e as metas por classe do perfil selecionado", () => {
    expect(snap.profile).toBe("< de 100k");
    const t = Object.fromEntries(snap.classes.map((c) => [c.key, c.targetPct]));
    expect(t).toMatchObject({ acoes: 0.35, fiis: 0.15, internacional: 0.15, rendaFixa: 0.35, reserva: 0 });
  });

  it("recalcula posições pelo livro de lançamentos, não pela coluna C da alocação", () => {
    const goau = snap.positions.find((p) => p.ticker === "GOAU4");
    expect(goau?.quantity).toBe(45);
    expect(goau?.price).toBe(10.9);
    expect(goau?.value).toBeCloseTo(490.5);
  });

  it("acusa a fórmula sobrescrita e a divergência de quantidade", () => {
    const ids = snap.issues.map((i) => i.id);
    expect(ids.some((id) => id.startsWith("formula-"))).toBe(true);
    expect(ids).toContain("qtd-GOAU4");
  });

  it("acusa valor de renda fixa digitado como texto, mas usa o número", () => {
    expect(snap.issues.some((i) => i.id === "texto-rf-40")).toBe(true);
    const cdb = snap.caixas.find((c) => c.caixa === 4)?.titles[0];
    expect(cdb?.invested).toBe(500);
    expect(cdb?.marketValue).toBe(505.2);
    expect(cdb?.valueMonth).toBe(11);
  });

  it("encontra as 4 caixas e ignora o resumo repetido de totais", () => {
    expect(snap.caixas.map((c) => [c.caixa, c.titleRow, c.totalRow])).toEqual([
      [1, 4, 13], [2, 15, 24], [3, 26, 36], [4, 38, 47],
    ]);
    expect(snap.caixas[3].freeRows[0]).toBe(41);
  });

  it("a próxima linha do livro fica no fim (append-only)", () => {
    expect(snap.ledger.find((l) => l.classKey === "acoes")?.nextRow).toBe(15);
    expect(snap.ledger.find((l) => l.classKey === "position")?.nextRow).toBe(6);
  });

  it("usa a cotação da aba do app para papéis recomendados fora da carteira", () => {
    expect(snap.meta.find((m) => m.ticker === "SBSP3")?.price).toBe(125.4);
  });

  it("falha com mensagem clara quando falta aba obrigatória", () => {
    const wb = buildDemoWorkbook();
    delete wb.tabs[TAB.recomendacoes];
    expect(() => parseWorkbook(wb, { now: NOW })).toThrow(LayoutError);
  });

  it("sem defeitos, só sobram avisos informativos", () => {
    const clean = parseWorkbook(buildDemoWorkbook({ month: 12, withDefects: false }), { now: NOW });
    expect(clean.issues.filter((i) => i.severity === "erro")).toEqual([]);
  });
});
