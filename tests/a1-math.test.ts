import { describe, expect, it } from "vitest";
import { a1, colToIndex, indexToCol, parseRange } from "@/domain/a1";
import { alocarProporcional, floorCents, parseNumber } from "@/domain/math";

describe("A1", () => {
  it("converte colunas nos dois sentidos", () => {
    expect(colToIndex("A")).toBe(1);
    expect(colToIndex("T")).toBe(20);
    expect(colToIndex("AA")).toBe(27);
    expect(indexToCol(27)).toBe("AA");
  });
  it("monta e lê intervalos com acento e espaço no nome da aba", () => {
    const r = a1("renda variável", 6, 2, 6, 4);
    expect(r).toBe("'renda variável'!B6:D6");
    expect(parseRange(r)).toEqual({ tab: "renda variável", row1: 6, col1: 2, row2: 6, col2: 4 });
    expect(parseRange("'alocação'!G14")).toMatchObject({ tab: "alocação", row1: 14, col1: 7, row2: 14, col2: 7 });
  });
});

describe("números da planilha", () => {
  it("entende texto em formato brasileiro", () => {
    expect(parseNumber("R$ 1.234,56")).toBe(1234.56);
    expect(parseNumber("R$500")).toBe(500);
    expect(parseNumber("-R$ 961,79")).toBe(-961.79);
    expect(parseNumber("35,00%")).toBeCloseTo(0.35);
    expect(parseNumber("#DIV/0!")).toBeNull();
    expect(parseNumber("")).toBeNull();
    expect(parseNumber(12.5)).toBe(12.5);
  });
  it("floorCents nunca arredonda para cima", () => {
    expect(floorCents(10.999)).toBe(10.99);
    expect(floorCents(0.1 + 0.2)).toBe(0.3);
  });
  it("alocarProporcional respeita faltas e o valor disponível", () => {
    expect(alocarProporcional(1000, { a: 200, b: 300 })).toEqual({ alocado: { a: 200, b: 300 }, sobra: 500 });
    expect(alocarProporcional(100, { a: 100, b: 300 }).alocado).toEqual({ a: 25, b: 75 });
    const r = alocarProporcional(10, { a: 3, b: 3, c: 3 });
    expect(r.alocado.a + r.alocado.b + r.alocado.c).toBeLessThanOrEqual(10);
  });
});
