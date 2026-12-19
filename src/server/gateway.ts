import "server-only";
import { JWT } from "google-auth-library";
import { parseRange, quoteTab } from "@/domain/a1";
import { APP_LOG_HEADER, APP_REC_HEADER, READ_RANGES, TAB } from "@/domain/layout";
import type { CellWrite } from "@/domain/operations";
import type { Cell, Grid, RawWorkbook } from "@/domain/types";
import { buildDemoWorkbook, DEMO_EXTRA_PRICES } from "@/fixtures/demo-workbook";
import { ConfigError, getEnv } from "./env";

/** Acesso à planilha. Duas implementações: Google Sheets (real) e memória (modo demonstração). */
export interface SheetGateway {
  readonly mode: "sheets" | "demo";
  readWorkbook(): Promise<RawWorkbook>;
  readRanges(ranges: string[]): Promise<Grid[]>;
  writeRanges(writes: CellWrite[]): Promise<void>;
  appendRow(tab: string, row: Cell[]): Promise<void>;
  ensureTab(tab: string, header: Cell[]): Promise<boolean>;
}

// ---------------------------------------------------------------------------------------------
// Google Sheets (REST v4 com conta de serviço)
// ---------------------------------------------------------------------------------------------
const API = "https://sheets.googleapis.com/v4/spreadsheets";

class GoogleSheetsGateway implements SheetGateway {
  readonly mode = "sheets" as const;
  private jwt: JWT;

  constructor(private sheetId: string, sa: { client_email: string; private_key: string }) {
    this.jwt = new JWT({ email: sa.client_email, key: sa.private_key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  }

  private async call<T>(path: string, init: { method?: string; body?: unknown; query?: Record<string, string | string[]> } = {}): Promise<T> {
    let token: string | null | undefined;
    try {
      ({ token } = await this.jwt.getAccessToken());
    } catch (e) {
      throw new Error(
        `Não consegui autenticar a conta de serviço: ${(e as Error).message}. ` +
          `Confira GOOGLE_SERVICE_ACCOUNT_JSON no .env.local (o JSON inteiro em uma linha, com a private_key completa).`,
      );
    }
    const url = new URL(`${API}/${this.sheetId}${path}`);
    for (const [k, v] of Object.entries(init.query ?? {})) {
      for (const item of Array.isArray(v) ? v : [v]) url.searchParams.append(k, item);
    }
    const res = await fetch(url, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: init.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(describeGoogleError(res.status, await res.text(), this.sheetId));
    return (await res.json()) as T;
  }

  private async meta(): Promise<{ titles: string[]; locale: string }> {
    const data = await this.call<{ properties: { locale: string }; sheets: { properties: { title: string } }[] }>("", {
      query: { fields: "properties.locale,sheets.properties.title" },
    });
    return { titles: data.sheets.map((s) => s.properties.title), locale: data.properties.locale };
  }

  async readWorkbook(): Promise<RawWorkbook> {
    const { titles, locale } = await this.meta();
    const wanted = Object.keys(READ_RANGES).filter((t) => titles.includes(t));
    const ranges = wanted.map((t) => `${quoteTab(t)}!${READ_RANGES[t as keyof typeof READ_RANGES]}`);
    const [values, formulas] = await Promise.all([
      this.call<{ valueRanges: { values?: Grid }[] }>("/values:batchGet", {
        query: { ranges, valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "FORMATTED_STRING" },
      }),
      this.call<{ valueRanges: { values?: Grid }[] }>("/values:batchGet", {
        query: { ranges: [`${quoteTab(TAB.alocacao)}!A1:C200`], valueRenderOption: "FORMULA" },
      }),
    ]);
    const tabs: Record<string, Grid> = {};
    wanted.forEach((t, i) => (tabs[t] = values.valueRanges[i]?.values ?? []));
    return { tabs, alocacaoFormulas: formulas.valueRanges[0]?.values ?? [], locale };
  }

  async readRanges(ranges: string[]): Promise<Grid[]> {
    if (!ranges.length) return [];
    const data = await this.call<{ valueRanges: { values?: Grid }[] }>("/values:batchGet", {
      query: { ranges, valueRenderOption: "UNFORMATTED_VALUE" },
    });
    return data.valueRanges.map((v) => v.values ?? []);
  }

  async writeRanges(writes: CellWrite[]): Promise<void> {
    if (!writes.length) return;
    await this.call("/values:batchUpdate", {
      method: "POST",
      body: {
        valueInputOption: "USER_ENTERED",
        data: writes.map((w) => ({ range: w.range, values: w.values.map((r) => r.map((c) => (c === null ? "" : c))) })),
      },
    });
  }

  async appendRow(tab: string, row: Cell[]): Promise<void> {
    await this.call(`/values/${encodeURIComponent(`${quoteTab(tab)}!A1`)}:append`, {
      method: "POST",
      query: { valueInputOption: "RAW", insertDataOption: "INSERT_ROWS" },
      body: { values: [row.map((c) => (c === null ? "" : c))] },
    });
  }

  async ensureTab(tab: string, header: Cell[]): Promise<boolean> {
    const { titles } = await this.meta();
    if (titles.includes(tab)) return false;
    await this.call(":batchUpdate", { method: "POST", body: { requests: [{ addSheet: { properties: { title: tab } } }] } });
    await this.writeRanges([{ range: `${quoteTab(tab)}!A1`, values: [header] }]);
    return true;
  }
}

/** Traduz o erro do Google para uma orientação concreta, mantendo o motivo original. */
export function describeGoogleError(status: number, body: string, sheetId: string): string {
  let message = body.slice(0, 300);
  let reason = "";
  let project = "";
  try {
    const err = (JSON.parse(body) as { error?: { message?: string; status?: string; details?: { reason?: string; metadata?: Record<string, string> }[] } }).error;
    message = err?.message ?? message;
    const info = err?.details?.find((d) => d.reason);
    reason = info?.reason ?? err?.status ?? "";
    project = info?.metadata?.consumer?.replace("projects/", "") ?? "";
  } catch {
    /* corpo não é JSON */
  }
  if (reason === "SERVICE_DISABLED" || /has not been used|is disabled/i.test(message)) {
    return `A Google Sheets API não está ativada no projeto do Google Cloud${project ? ` (${project})` : ""}. ` +
      `Ative em https://console.cloud.google.com/apis/library/sheets.googleapis.com, espere 1 a 2 minutos e recarregue.`;
  }
  if (status === 403) {
    return `Sem permissão na planilha ${sheetId}. Confira se o client_email da conta de serviço está como Editor ` +
      `e se o SHEET_ID é o desta planilha. Resposta do Google: ${message}`;
  }
  if (status === 404) return `Planilha ${sheetId} não encontrada. Confira o SHEET_ID (trecho entre /d/ e /edit na URL).`;
  if (status === 400) return `O Google recusou a requisição: ${message}`;
  return `Google Sheets respondeu ${status}: ${message}`;
}

// ---------------------------------------------------------------------------------------------
// Memória (modo demonstração). Mantém o estado enquanto o servidor estiver de pé.
// ---------------------------------------------------------------------------------------------
class MemoryGateway implements SheetGateway {
  readonly mode = "demo" as const;
  constructor(private wb: RawWorkbook) {}

  async readWorkbook(): Promise<RawWorkbook> {
    return structuredClone(this.wb);
  }

  private grid(tab: string): Grid {
    const g = this.wb.tabs[tab];
    if (!g) throw new Error(`Aba inexistente: ${tab}`);
    return g;
  }

  async readRanges(ranges: string[]): Promise<Grid[]> {
    return ranges.map((r) => {
      const { tab, row1, col1, row2, col2 } = parseRange(r);
      const g = this.wb.tabs[tab] ?? [];
      const out: Grid = [];
      for (let i = row1; i <= row2; i++) {
        const row: Cell[] = [];
        for (let j = col1; j <= col2; j++) row.push(g[i - 1]?.[j - 1] ?? null);
        out.push(row);
      }
      return trimGrid(out);
    });
  }

  async writeRanges(writes: CellWrite[]): Promise<void> {
    for (const w of writes) {
      const { tab, row1, col1 } = parseRange(w.range);
      const g = this.grid(tab);
      w.values.forEach((rowValues, i) =>
        rowValues.forEach((v, j) => {
          const r = row1 + i - 1;
          while (g.length <= r) g.push([]);
          g[r][col1 + j - 1] = evalDemo(v, g[r][0]);
        }),
      );
    }
  }

  async appendRow(tab: string, row: Cell[]): Promise<void> {
    this.grid(tab).push([...row]);
  }

  async ensureTab(tab: string, header: Cell[]): Promise<boolean> {
    if (this.wb.tabs[tab]) return false;
    this.wb.tabs[tab] = [[...header]];
    return true;
  }
}

/** No modo demo não existe GOOGLEFINANCE: a fórmula de cotação vira um preço fictício estável. */
function evalDemo(v: Cell, tickerCell: Cell): Cell {
  if (typeof v !== "string" || !v.startsWith("=")) return v;
  if (v.includes("GOOGLEFINANCE")) {
    const t = String(tickerCell ?? "").toUpperCase();
    return DEMO_EXTRA_PRICES[t] ?? 10 + (t.split("").reduce((s, c) => s + c.charCodeAt(0), 0) % 90);
  }
  return v;
}

function trimGrid(g: Grid): Grid {
  return g.map((r) => {
    const copy = [...r];
    while (copy.length && (copy[copy.length - 1] === null || copy[copy.length - 1] === "")) copy.pop();
    return copy;
  });
}

const globalForGateway = globalThis as unknown as { __demoGateway?: MemoryGateway };

export function getGateway(): SheetGateway {
  const env = getEnv();
  if (env.problems.length) throw new ConfigError(`Configuração incompleta: ${env.problems.join(" ")}`);
  if (env.mode === "sheets" && env.sheetId && env.serviceAccount) return new GoogleSheetsGateway(env.sheetId, env.serviceAccount);
  globalForGateway.__demoGateway ??= new MemoryGateway(buildDemoWorkbook());
  return globalForGateway.__demoGateway;
}

/** Só para testes: gateway em memória isolado. */
export function createMemoryGateway(wb: RawWorkbook): SheetGateway {
  return new MemoryGateway(wb);
}

export const APP_TABS: [string, Cell[]][] = [
  [TAB.appLog, APP_LOG_HEADER],
  [TAB.appRecomendacoes, APP_REC_HEADER],
];
