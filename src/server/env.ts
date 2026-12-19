
export interface AppEnv {
  mode: "sheets" | "demo";
  sheetId: string | null;
  serviceAccount: { client_email: string; private_key: string } | null;
  appPassword: string | null;
  sessionSecret: string | null;
}

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cached) return cached;
  const sheetId = process.env.SHEET_ID?.trim() || null;
  const rawSa = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || null;
  let serviceAccount: AppEnv["serviceAccount"] = null;
  if (rawSa) {
    try {
      const json = rawSa.startsWith("{") ? rawSa : Buffer.from(rawSa, "base64").toString("utf8");
      const parsed = JSON.parse(json) as { client_email?: string; private_key?: string };
      if (parsed.client_email && parsed.private_key) {
        serviceAccount = { client_email: parsed.client_email, private_key: parsed.private_key.replace(/\\n/g, "\n") };
      }
    } catch {
      throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON inválido: use o JSON da conta de serviço (texto puro ou base64).");
    }
  }
  cached = {
    mode: sheetId && serviceAccount ? "sheets" : "demo",
    sheetId,
    serviceAccount,
    appPassword: process.env.APP_PASSWORD?.trim() || null,
    sessionSecret: process.env.SESSION_SECRET?.trim() || null,
  };
  return cached;
}
