import { afterEach, describe, expect, it } from "vitest";
import { getEnv, resetEnvCache } from "@/server/env";

const KEYS = ["SHEET_ID", "GOOGLE_SERVICE_ACCOUNT_JSON", "APP_PASSWORD", "SESSION_SECRET", "VERCEL_ENV", "ALLOW_DEMO"];
const SA = JSON.stringify({ client_email: "x@y.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n" });

function withEnv(vars: Record<string, string>) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, vars);
  resetEnvCache();
  return getEnv();
}

afterEach(() => withEnv({}));

describe("getEnv", () => {
  it("localmente, sem variáveis, cai no modo demonstração sem problemas", () => {
    expect(withEnv({})).toMatchObject({ mode: "demo", problems: [] });
  });

  it("publicado na Vercel sem planilha, recusa o modo demo silencioso", () => {
    const env = withEnv({ VERCEL_ENV: "production" });
    expect(env.problems.join(" ")).toMatch(/SHEET_ID.*GOOGLE_SERVICE_ACCOUNT_JSON/);
  });

  it("ALLOW_DEMO=true libera o demo publicado (vitrine)", () => {
    expect(withEnv({ VERCEL_ENV: "preview", ALLOW_DEMO: "true" }).problems).toEqual([]);
  });

  it("com a planilha real, exige senha e segredo de sessão forte", () => {
    const env = withEnv({ SHEET_ID: "abc", GOOGLE_SERVICE_ACCOUNT_JSON: SA, SESSION_SECRET: "curto" });
    expect(env.mode).toBe("sheets");
    expect(env.problems.join(" ")).toMatch(/APP_PASSWORD.*SESSION_SECRET muito curto/);
  });

  it("configuração completa não tem problemas e converte \\n da chave", () => {
    const env = withEnv({ SHEET_ID: "abc", GOOGLE_SERVICE_ACCOUNT_JSON: SA, APP_PASSWORD: "s", SESSION_SECRET: "x".repeat(40) });
    expect(env.problems).toEqual([]);
    expect(env.serviceAccount?.private_key).toContain("\nabc\n");
  });

  it("aceita o JSON em base64 e acusa JSON inválido sem derrubar o app", () => {
    expect(withEnv({ SHEET_ID: "a", GOOGLE_SERVICE_ACCOUNT_JSON: Buffer.from(SA).toString("base64"), APP_PASSWORD: "s", SESSION_SECRET: "x".repeat(40) }).mode).toBe("sheets");
    expect(withEnv({ SHEET_ID: "a", GOOGLE_SERVICE_ACCOUNT_JSON: "{quebrado" }).problems[0]).toMatch(/inválido/);
  });
});
