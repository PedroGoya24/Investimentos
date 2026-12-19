import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "./env";

export const SESSION_COOKIE = "inv_session";
export const MAX_AGE_S = 60 * 60 * 24 * 7;

function secret(): string | null {
  const env = getEnv();
  return env.sessionSecret ?? (env.mode === "demo" ? "demo-secret-nao-usar-em-producao" : null);
}

/** Sem APP_PASSWORD no modo demo, o login fica desligado. Em modo planilha, a senha é obrigatória. */
export function authRequired(): boolean {
  const env = getEnv();
  // Com configuração incompleta o app não lê dados; a página mostra só o que falta configurar.
  if (env.problems.length) return false;
  return env.mode === "sheets" || Boolean(env.appPassword);
}

export function sign(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function createToken(now = Date.now()): string {
  const key = secret();
  if (!key) throw new Error("SESSION_SECRET não configurado.");
  const payload = `v1.${now + MAX_AGE_S * 1000}`;
  return `${payload}.${sign(payload, key)}`;
}

export function verifyToken(token: string | undefined, now = Date.now()): boolean {
  const key = secret();
  if (!token || !key) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(payload, key));
  const given = Buffer.from(parts[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  return Number(parts[1]) > now;
}

