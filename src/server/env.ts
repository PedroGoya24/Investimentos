export interface AppEnv {
  mode: "sheets" | "demo";
  sheetId: string | null;
  serviceAccount: { client_email: string; private_key: string } | null;
  appPassword: string | null;
  sessionSecret: string | null;
  /** Problemas de configuração. Com algum problema, o app não lê nem grava nada. */
  problems: string[];
}

let cached: AppEnv | null = null;

/** Publicado na Vercel (produção ou preview). Localmente `VERCEL_ENV` não existe ou é "development". */
function isDeployed(): boolean {
  const v = process.env.VERCEL_ENV;
  return v === "production" || v === "preview";
}

export function getEnv(): AppEnv {
  if (cached) return cached;
  const problems: string[] = [];
  const sheetId = process.env.SHEET_ID?.trim() || null;
  const rawSa = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || null;
  let serviceAccount: AppEnv["serviceAccount"] = null;
  if (rawSa) {
    try {
      const json = rawSa.startsWith("{") ? rawSa : Buffer.from(rawSa, "base64").toString("utf8");
      const parsed = JSON.parse(json) as { client_email?: string; private_key?: string };
      if (parsed.client_email && parsed.private_key) {
        serviceAccount = { client_email: parsed.client_email, private_key: parsed.private_key.replace(/\\n/g, "\n") };
      } else {
        problems.push("GOOGLE_SERVICE_ACCOUNT_JSON não tem client_email e private_key.");
      }
    } catch {
      problems.push("GOOGLE_SERVICE_ACCOUNT_JSON inválido: use o JSON da conta de serviço inteiro (texto ou base64).");
    }
  }
  const appPassword = process.env.APP_PASSWORD?.trim() || null;
  const sessionSecret = process.env.SESSION_SECRET?.trim() || null;
  const mode: AppEnv["mode"] = sheetId && serviceAccount ? "sheets" : "demo";

  if (mode === "demo" && isDeployed() && process.env.ALLOW_DEMO !== "true") {
    // Em produção, modo demo silencioso faria registros sumirem numa planilha fictícia.
    if (!sheetId) problems.push("SHEET_ID não configurado.");
    if (!rawSa) problems.push("GOOGLE_SERVICE_ACCOUNT_JSON não configurado.");
  }
  if (mode === "sheets") {
    if (!appPassword) problems.push("APP_PASSWORD não configurado (obrigatório com a planilha real).");
    if (!sessionSecret) problems.push("SESSION_SECRET não configurado (obrigatório com a planilha real).");
    else if (sessionSecret.length < 32) problems.push("SESSION_SECRET muito curto: use pelo menos 32 caracteres.");
  }

  cached = { mode, sheetId, serviceAccount, appPassword, sessionSecret, problems };
  return cached;
}

/** Só para testes. */
export function resetEnvCache() {
  cached = null;
}

export class ConfigError extends Error {}
