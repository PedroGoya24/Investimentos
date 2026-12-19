import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getEnv } from "./env";
import { authRequired, createToken, MAX_AGE_S, SESSION_COOKIE, sign, verifyToken } from "./session-token";

export { SESSION_COOKIE };

export function checkPassword(candidate: string): boolean {
  const env = getEnv();
  if (!env.appPassword) return false;
  const a = Buffer.from(sign(candidate, "pw"));
  const b = Buffer.from(sign(env.appPassword, "pw"));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Chamado no início de toda server action: ações são endpoints POST públicos no Next 16. */
export async function requireSession(): Promise<void> {
  if (!authRequired()) return;
  const store = await cookies();
  if (!verifyToken(store.get(SESSION_COOKIE)?.value)) throw new Error("Sessão expirada. Entre de novo.");
}

export async function startSession(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, createToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_S,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
