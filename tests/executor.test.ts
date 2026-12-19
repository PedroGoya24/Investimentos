import { describe, expect, it } from "vitest";
import { planBuy, planFixedIncome, tradeInput } from "@/domain/operations";
import { parseWorkbook } from "@/domain/parse";
import { buildDemoWorkbook } from "@/fixtures/demo-workbook";
import { createMemoryGateway } from "@/server/gateway";
import { executePlan, initAppTabs } from "@/server/portfolio";
import { TAB } from "@/domain/layout";

const buy = (opId: string) => (s: Parameters<typeof planBuy>[0]) =>
  planBuy(s, tradeInput.parse({ opId, classKey: "acoes", ticker: "SBSP3", quantity: 2, unitPrice: 125.4 }));

describe("executePlan", () => {
  it("grava, registra no app_log e a posição aparece na próxima leitura", async () => {
    const gw = createMemoryGateway(buildDemoWorkbook({ month: 12 }));
    const r = await executePlan(buy("op-aaaaaaaa"), gw);
    expect(r).toMatchObject({ ok: true, status: "executado", ranges: ["'renda variável'!B15:D15"] });
    const snap = parseWorkbook(await gw.readWorkbook());
    expect(snap.positions.find((p) => p.ticker === "SBSP3")?.quantity).toBe(2);
    expect(snap.log[0]).toMatchObject({ opId: "op-aaaaaaaa", kind: "compra" });
  });

  it("é idempotente: o mesmo opId não grava duas vezes", async () => {
    const gw = createMemoryGateway(buildDemoWorkbook({ month: 12 }));
    await executePlan(buy("op-bbbbbbbb"), gw);
    const again = await executePlan(buy("op-bbbbbbbb"), gw);
    expect(again).toMatchObject({ ok: true, status: "ja_registrado" });
    const snap = parseWorkbook(await gw.readWorkbook());
    expect(snap.positions.find((p) => p.ticker === "SBSP3")?.quantity).toBe(2);
  });

  it("dois envios diferentes vão para linhas diferentes (append-only)", async () => {
    const gw = createMemoryGateway(buildDemoWorkbook({ month: 12 }));
    await executePlan(buy("op-cccccccc"), gw);
    const second = await executePlan(buy("op-dddddddd"), gw);
    expect(second.ok && second.ranges).toEqual(["'renda variável'!B16:D16"]);
  });

  it("aborta se a célula de destino deixou de estar vazia entre a leitura e a escrita", async () => {
    const gw = createMemoryGateway(buildDemoWorkbook({ month: 12 }));
    const r = await executePlan((s) => {
      const plan = buy("op-eeeeeeee")(s);
      // Simula uma edição manual concorrente na linha de destino.
      void gw.writeRanges([{ range: plan.expectEmpty[0], values: [["XXXX3", 1, 1]] }]);
      return plan;
    }, gw);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/mudou/);
  });

  it("devolve erro de negócio sem gravar nada", async () => {
    const gw = createMemoryGateway(buildDemoWorkbook({ month: 12 }));
    const before = JSON.stringify(await gw.readWorkbook());
    const r = await executePlan((s) => {
      const caixa = s.caixas.find((c) => c.caixa === 4)!;
      caixa.freeRows = [];
      return planFixedIncome(s, { opId: "op-ffffffff", caixa: 4, maturity: "2027", broker: "Nubank", asset: "CDB", rate: "100% CDI", amount: 10 });
    }, gw);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(await gw.readWorkbook())).toBe(before);
  });
});

describe("initAppTabs", () => {
  it("cria as abas do app numa planilha que não as tem e cadastra os recomendados", async () => {
    const wb = buildDemoWorkbook({ month: 12 });
    delete wb.tabs[TAB.appLog];
    delete wb.tabs[TAB.appRecomendacoes];
    const gw = createMemoryGateway(wb);
    const r = await initAppTabs(gw);
    expect(r.ok).toBe(true);
    const snap = parseWorkbook(await gw.readWorkbook());
    expect(snap.appTabs).toEqual({ log: true, recommendations: true });
    expect(snap.meta.length).toBe(snap.recommended.length);
    expect(snap.meta.every((m) => m.price !== null)).toBe(true);
  });
});

import { describeGoogleError } from "@/server/gateway";

describe("describeGoogleError", () => {
  it("reconhece a API desativada, que também vem como 403", () => {
    const body = JSON.stringify({ error: { code: 403, message: "Google Sheets API has not been used in project 123 before or it is disabled.", status: "PERMISSION_DENIED", details: [{ reason: "SERVICE_DISABLED", metadata: { consumer: "projects/123" } }] } });
    expect(describeGoogleError(403, body, "abc")).toMatch(/não está ativada.*123/);
  });
  it("403 de permissão mostra a resposta do Google", () => {
    const body = JSON.stringify({ error: { code: 403, message: "The caller does not have permission", status: "PERMISSION_DENIED" } });
    expect(describeGoogleError(403, body, "abc")).toMatch(/Editor.*The caller does not have permission/);
  });
  it("404 orienta sobre o SHEET_ID", () => {
    expect(describeGoogleError(404, "{}", "abc")).toMatch(/SHEET_ID/);
  });
});
