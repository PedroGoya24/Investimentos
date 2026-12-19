import { describe, expect, it } from "vitest";
import { parseWorkbook } from "@/domain/parse";
import {
  OperationError,
  planAporte,
  planBuy,
  planFixedIncome,
  planRecommendation,
  planSell,
  priceFormula,
  tradeInput,
} from "@/domain/operations";
import { buildDemoWorkbook } from "@/fixtures/demo-workbook";

const NOW = new Date("2026-12-19T12:00:00-03:00");
const snap = parseWorkbook(buildDemoWorkbook({ month: 12 }), { now: NOW });
const id = "op-12345678";

describe("operações de escrita", () => {
  it("compra vira linha nova no fim do livro da classe", () => {
    const p = planBuy(snap, tradeInput.parse({ opId: id, classKey: "acoes", ticker: "sbsp3", quantity: 3, unitPrice: 125.4 }));
    expect(p.writes).toEqual([{ range: "'renda variável'!B15:D15", values: [["SBSP3", 3, 376.2]] }]);
    expect(p.expectEmpty).toEqual(["'renda variável'!B15:D15"]);
  });

  it("FIIs e internacional escrevem nas próprias colunas", () => {
    const f = planBuy(snap, tradeInput.parse({ opId: id, classKey: "fiis", ticker: "TRXF11", quantity: 1, unitPrice: 99.8 }));
    expect(f.writes[0].range).toBe("'renda variável'!F11:H11");
    const i = planBuy(snap, tradeInput.parse({ opId: id, classKey: "internacional", ticker: "MSFT34", quantity: 1, unitPrice: 107.3 }));
    expect(i.writes[0].range).toBe("'renda variável'!J12:L12");
  });

  it("venda baixa o custo pelo preço médio e calcula o resultado", () => {
    const p = planSell(snap, tradeInput.parse({ opId: id, classKey: "acoes", ticker: "CAML3", quantity: 90, unitPrice: 5.2 }));
    expect(p.writes[0].values).toEqual([["CAML3", -90, -522]]);
    expect(p.detail.realized).toBe(-54);
  });

  it("recusa vender mais do que tem", () => {
    expect(() => planSell(snap, tradeInput.parse({ opId: id, classKey: "acoes", ticker: "CAML3", quantity: 91, unitPrice: 5 }))).toThrow(
      OperationError,
    );
  });

  it("renda fixa usa a primeira linha livre da caixa e a coluna do mês atual", () => {
    const p = planFixedIncome(snap, {
      opId: id, caixa: 1, maturity: "2037", broker: "Nubank", asset: "Tesouro IPCA+ 2037", rate: "IPCA+6,10%", amount: 800,
    });
    expect(p.writes.map((w) => w.range)).toEqual(["'renda fixa e reserva'!B6:G6", "'renda fixa e reserva'!T6"]);
  });

  it("aporte do mês escreve só em alocação!G14", () => {
    expect(planAporte(snap, { opId: id, amount: 2500 }).writes).toEqual([{ range: "'alocação'!G14", values: [[2500]] }]);
  });

  it("recomendação atualiza a linha existente ou cria no fim", () => {
    const upd = planRecommendation(snap, { opId: id, ticker: "SUZB3", classKey: "acoes", ceilingPrice: 55, action: "comprar" });
    expect(upd.writes[0].range).toBe("'app_recomendacoes'!A3:F3");
    const add = planRecommendation(snap, { opId: id, ticker: "PETR4", classKey: "acoes", ceilingPrice: "", action: "comprar" });
    expect(add.writes[0].range).toBe("'app_recomendacoes'!A6:F6");
    expect(add.expectEmpty).toEqual(["'app_recomendacoes'!A6:F6"]);
  });

  it("valida entradas antes de montar a escrita", () => {
    expect(tradeInput.safeParse({ opId: "x", classKey: "acoes", ticker: "SBSP3", quantity: 1, unitPrice: 1 }).success).toBe(false);
    expect(tradeInput.safeParse({ opId: id, classKey: "acoes", ticker: "SB SP3", quantity: 1, unitPrice: 1 }).success).toBe(false);
    expect(tradeInput.safeParse({ opId: id, classKey: "acoes", ticker: "SBSP3", quantity: -1, unitPrice: 1 }).success).toBe(false);
  });

  it("fórmula de cotação segue o separador da localidade", () => {
    expect(priceFormula("SBSP3", "acoes", ";")).toBe('=IFERROR(GOOGLEFINANCE("BVMF:SBSP3");"")');
    expect(priceFormula("SBSP3", "acoes", ",")).toBe('=IFERROR(GOOGLEFINANCE("BVMF:SBSP3"),"")');
  });
});
