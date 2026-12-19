import type { ClassKey } from "@/domain/types";

export const CLASS_COLOR: Record<ClassKey, string> = {
  acoes: "var(--c-acoes)",
  fiis: "var(--c-fiis)",
  internacional: "var(--c-internacional)",
  rendaFixa: "var(--c-rendaFixa)",
  position: "var(--c-position)",
  reserva: "var(--c-reserva)",
  cripto: "var(--c-cripto)",
};

export const TABS = [
  { id: "visao", label: "Visão geral" },
  { id: "plano", label: "Plano do mês" },
  { id: "carteira", label: "Carteira" },
  { id: "renda-fixa", label: "Renda fixa" },
  { id: "recomendacoes", label: "Recomendações" },
  { id: "saude", label: "Saúde da planilha" },
  { id: "historico", label: "Histórico" },
] as const;
export type TabId = (typeof TABS)[number]["id"];
