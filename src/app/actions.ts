"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodType } from "zod";
import {
  aporteInput,
  fixedIncomeInput,
  fixedIncomeValueInput,
  planAporte,
  planBuy,
  planFixedIncome,
  planFixedIncomeValue,
  planRecommendation,
  planSell,
  recommendationInput,
  tradeInput,
  type WritePlan,
} from "@/domain/operations";
import type { PortfolioSnapshot } from "@/domain/types";
import { checkPassword, endSession, requireSession, startSession } from "@/server/auth";
import { executePlan, initAppTabs, type ExecResult } from "@/server/portfolio";

async function run<T>(schema: ZodType<T>, input: unknown, build: (s: PortfolioSnapshot, v: T) => WritePlan): Promise<ExecResult> {
  try {
    await requireSession();
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const result = await executePlan((snapshot) => build(snapshot, parsed.data));
  if (result.ok) revalidatePath("/");
  return result;
}

export async function buyAction(input: unknown) {
  return run(tradeInput, input, planBuy);
}
export async function sellAction(input: unknown) {
  return run(tradeInput, input, planSell);
}
export async function fixedIncomeAction(input: unknown) {
  return run(fixedIncomeInput, input, planFixedIncome);
}
export async function fixedIncomeValueAction(input: unknown) {
  return run(fixedIncomeValueInput, input, planFixedIncomeValue);
}
export async function aporteAction(input: unknown) {
  return run(aporteInput, input, planAporte);
}
export async function recommendationAction(input: unknown) {
  return run(recommendationInput, input, planRecommendation);
}

export async function initTabsAction(): Promise<ExecResult> {
  try {
    await requireSession();
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const r = await initAppTabs();
  if (r.ok) revalidatePath("/");
  return r;
}

export async function loginAction(_: { error?: string } | undefined, form: FormData): Promise<{ error?: string }> {
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "/");
  await new Promise((r) => setTimeout(r, 400)); // freia tentativa por força bruta
  if (!checkPassword(password)) return { error: "Senha incorreta." };
  await startSession();
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}
