"use client";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { CAIXA_LABEL, CLASS_LABEL, EQUITY_CLASSES } from "@/domain/layout";
import {
  fixedIncomeInput,
  fixedIncomeValueInput,
  planBuy,
  planFixedIncome,
  planFixedIncomeValue,
  planRecommendation,
  planSell,
  recommendationInput,
  tradeInput,
  type WritePlan,
} from "@/domain/operations";
import type { CaixaKey, EquityClass, FixedIncomeTitle, PortfolioSnapshot, RecommendationAction } from "@/domain/types";
import { money, newOpId, qty } from "@/lib/format";
import {
  buyAction,
  fixedIncomeAction,
  fixedIncomeValueAction,
  recommendationAction,
  sellAction,
} from "@/app/actions";
import type { ExecResult } from "@/server/portfolio";
import { Button, Field, Input, Select, Badge } from "@/components/ui";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import ui from "@/components/ui/ui.module.css";

/** Executa a ação no servidor e mostra o resultado. */
function useOperation(onDone: (r: ExecResult) => void) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const run = (fn: () => Promise<ExecResult>) =>
    start(async () => {
      const r = await fn().catch((e: Error) => ({ ok: false as const, error: e.message }));
      if (r.ok) {
        toast({
          tone: "ok",
          title: r.status === "ja_registrado"
            ? "Já estava registrado"
            : r.mode === "demo"
              ? "Gravado só na planilha fictícia (modo demonstração)"
              : "Gravado na planilha",
          detail: r.mode === "demo" ? `${r.summary}. Sua planilha real NÃO foi alterada: configure o .env.local (README).` : r.summary,
        });
      } else {
        toast({ tone: "err", title: "Não foi gravado", detail: r.error });
      }
      onDone(r);
    });
  return { pending, run };
}

type Preview = { plan: WritePlan } | { error: string } | { hint: string };

function buildPreview<T>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, value: unknown, build: (v: T) => WritePlan): Preview {
  const parsed = schema.safeParse(value);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  try {
    return { plan: build(parsed.data) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export function WritePreview({ preview }: { preview: Preview }) {
  if ("hint" in preview) return <p className="small muted">{preview.hint}</p>;
  if ("error" in preview) return <p className={ui.error} role="alert">{preview.error}</p>;
  return (
    <div className={ui.preview} aria-label="Prévia da escrita">
      <span className="small"><strong>O que será gravado na planilha</strong></span>
      {preview.plan.writes.map((w) => (
        <div key={w.range} className={ui.previewRow}>
          <span className={ui.previewRange}>{w.range}</span>
          <span className="num">{w.values.map((r) => r.map((c) => (c === null ? "∅" : typeof c === "number" ? c.toLocaleString("pt-BR") : String(c).slice(0, 40))).join(" | ")).join(" / ")}</span>
        </div>
      ))}
      <span className="small muted">{preview.plan.summary}</span>
    </div>
  );
}

function Footer({ onClose, onConfirm, pending, disabled, label, danger }: {
  onClose: () => void; onConfirm: () => void; pending: boolean; disabled: boolean; label: string; danger?: boolean;
}) {
  return (
    <>
      <Button variant="ghost" onClick={onClose} disabled={pending}>Cancelar</Button>
      <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={pending} disabled={disabled}>{label}</Button>
    </>
  );
}

// -------------------------------------------------------------------------------------------
// Compra / venda
// -------------------------------------------------------------------------------------------
export interface TradeDefaults {
  mode: "compra" | "venda";
  classKey?: EquityClass;
  ticker?: string;
  quantity?: number;
  unitPrice?: number | null;
}

export function TradeDialog({ snapshot, defaults, onClose, onDone }: {
  snapshot: PortfolioSnapshot; defaults: TradeDefaults | null; onClose: () => void; onDone?: (r: ExecResult) => void;
}) {
  return defaults ? <TradeDialogInner key={JSON.stringify(defaults)} snapshot={snapshot} defaults={defaults} onClose={onClose} onDone={onDone} /> : null;
}

function TradeDialogInner({ snapshot, defaults, onClose, onDone }: {
  snapshot: PortfolioSnapshot; defaults: TradeDefaults; onClose: () => void; onDone?: (r: ExecResult) => void;
}) {
  const opId = useMemo(() => newOpId(), []);
  const [classKey, setClassKey] = useState<EquityClass>(defaults.classKey ?? "acoes");
  const [ticker, setTicker] = useState(defaults.ticker ?? "");
  const [quantity, setQuantity] = useState(toInput(defaults.quantity));
  const [unitPrice, setUnitPrice] = useState(toInput(defaults.unitPrice));
  const sell = defaults.mode === "venda";
  const position = snapshot.positions.find((p) => p.classKey === classKey && p.ticker === ticker.toUpperCase());
  const value = { opId, classKey, ticker, quantity: toNum(quantity), unitPrice: toNum(unitPrice) };
  const preview: Preview = !ticker.trim() || !quantity.trim() || !unitPrice.trim()
    ? { hint: "Preencha papel, quantidade e preço para ver o que será gravado." }
    : buildPreview(tradeInput, value, (v) => (sell ? planSell(snapshot, v) : planBuy(snapshot, v)));
  const { pending, run } = useOperation((r) => { onDone?.(r); if (r.ok) onClose(); });
  const total = (toNum(quantity) ?? 0) * (toNum(unitPrice) ?? 0);

  return (
    <Dialog
      open
      onClose={onClose}
      title={sell ? "Registrar venda" : "Registrar compra"}
      description={sell
        ? "A venda entra como lançamento negativo no livro da renda variável, baixando o custo pelo preço médio."
        : "Use o preço e a quantidade que de fato foram executados na corretora."}
      footer={<Footer onClose={onClose} pending={pending} disabled={!("plan" in preview)} danger={sell}
        label={sell ? "Confirmar venda" : "Confirmar compra"}
        onConfirm={() => run(() => (sell ? sellAction(value) : buyAction(value)))} />}
    >
      <div className={ui.formGrid}>
        <Field label="Classe" htmlFor="t-class">
          <Select id="t-class" value={classKey} onChange={(e) => setClassKey(e.target.value as EquityClass)} disabled={Boolean(defaults.classKey)}>
            {EQUITY_CLASSES.map((c) => <option key={c} value={c}>{CLASS_LABEL[c]}</option>)}
          </Select>
        </Field>
        <Field label="Papel" htmlFor="t-ticker" hint={position ? `Em carteira: ${qty(position.quantity)} · PM ${money(position.averagePrice)}` : sell ? "Sem posição" : "Papel novo na carteira"}>
          <Input id="t-ticker" value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} placeholder="SBSP3" autoComplete="off" disabled={Boolean(defaults.ticker)} />
        </Field>
        <Field label="Quantidade" htmlFor="t-qty">
          <Input id="t-qty" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} autoFocus={!defaults.quantity} />
        </Field>
        <Field label="Preço executado (R$)" htmlFor="t-price" hint={total > 0 ? `Total ${money(total)}` : undefined}>
          <Input id="t-price" inputMode="decimal" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
        </Field>
      </div>
      <WritePreview preview={preview} />
    </Dialog>
  );
}

// -------------------------------------------------------------------------------------------
// Renda fixa: novo título
// -------------------------------------------------------------------------------------------
export function FixedIncomeDialog({ snapshot, defaults, onClose, onDone }: {
  snapshot: PortfolioSnapshot; defaults: { caixa: CaixaKey; amount?: number } | null; onClose: () => void; onDone?: (r: ExecResult) => void;
}) {
  return defaults ? <FixedIncomeInner key={JSON.stringify(defaults)} snapshot={snapshot} defaults={defaults} onClose={onClose} onDone={onDone} /> : null;
}

function FixedIncomeInner({ snapshot, defaults, onClose, onDone }: {
  snapshot: PortfolioSnapshot; defaults: { caixa: CaixaKey; amount?: number }; onClose: () => void; onDone?: (r: ExecResult) => void;
}) {
  const opId = useMemo(() => newOpId(), []);
  const [caixa, setCaixa] = useState<CaixaKey>(defaults.caixa);
  const [form, setForm] = useState({ maturity: "", broker: "Nubank", asset: "", rate: "", amount: toInput(defaults.amount) });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const value = { opId, caixa, ...form, amount: toNum(form.amount) };
  const preview: Preview = !form.asset.trim() || !form.rate.trim() || !form.maturity.trim() || !form.amount.trim()
    ? { hint: "Preencha título, taxa, vencimento e valor para ver o que será gravado." }
    : buildPreview(fixedIncomeInput, value, (v) => planFixedIncome(snapshot, v));
  const { pending, run } = useOperation((r) => { onDone?.(r); if (r.ok) onClose(); });

  return (
    <Dialog open onClose={onClose} title="Registrar aplicação em renda fixa"
      description="O título entra na primeira linha livre da caixa, com o valor aplicado também no mês atual."
      footer={<Footer onClose={onClose} pending={pending} disabled={!("plan" in preview)} label="Confirmar aplicação" onConfirm={() => run(() => fixedIncomeAction(value))} />}
    >
      <Field label="Caixa" htmlFor="f-caixa">
        <Select id="f-caixa" value={caixa} onChange={(e) => setCaixa(Number(e.target.value) as CaixaKey)}>
          {([1, 2, 3, 4] as CaixaKey[]).map((c) => <option key={c} value={c}>{CAIXA_LABEL[c]}</option>)}
        </Select>
      </Field>
      <div className={ui.formGrid}>
        <Field label="Título" htmlFor="f-asset"><Input id="f-asset" value={form.asset} onChange={set("asset")} placeholder="Tesouro IPCA+ 2037" autoFocus /></Field>
        <Field label="Taxa contratada" htmlFor="f-rate" hint="Confira a taxa mínima do relatório"><Input id="f-rate" value={form.rate} onChange={set("rate")} placeholder="IPCA+6,10%" /></Field>
        <Field label="Ano de vencimento" htmlFor="f-mat"><Input id="f-mat" inputMode="numeric" value={form.maturity} onChange={set("maturity")} placeholder="2037" /></Field>
        <Field label="Corretora" htmlFor="f-broker"><Input id="f-broker" value={form.broker} onChange={set("broker")} /></Field>
        <Field label="Valor aplicado (R$)" htmlFor="f-amount"><Input id="f-amount" inputMode="decimal" value={form.amount} onChange={set("amount")} /></Field>
      </div>
      <WritePreview preview={preview} />
    </Dialog>
  );
}

export function FixedIncomeValueDialog({ snapshot, title, onClose }: { snapshot: PortfolioSnapshot; title: FixedIncomeTitle | null; onClose: () => void }) {
  return title ? <FixedIncomeValueInner key={title.row} snapshot={snapshot} title={title} onClose={onClose} /> : null;
}

function FixedIncomeValueInner({ snapshot, title, onClose }: { snapshot: PortfolioSnapshot; title: FixedIncomeTitle; onClose: () => void }) {
  const opId = useMemo(() => newOpId(), []);
  const [amount, setAmount] = useState(toInput(title.marketValue));
  const value = { opId, row: title.row, amount: toNum(amount) };
  const preview = buildPreview(fixedIncomeValueInput, value, (v) => planFixedIncomeValue(snapshot, v));
  const { pending, run } = useOperation((r) => r.ok && onClose());
  return (
    <Dialog open onClose={onClose} title="Atualizar valor de mercado" description={`${title.asset} · ${title.broker}. Use o saldo bruto que aparece na corretora hoje.`}
      footer={<Footer onClose={onClose} pending={pending} disabled={!("plan" in preview)} label="Gravar valor" onConfirm={() => run(() => fixedIncomeValueAction(value))} />}
    >
      <Field label="Valor atual (R$)" htmlFor="v-amount" hint={`Último valor: ${money(title.marketValue)} · Investido: ${money(title.invested)}`}>
        <Input id="v-amount" large inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
      </Field>
      <WritePreview preview={preview} />
    </Dialog>
  );
}

// -------------------------------------------------------------------------------------------
// Recomendação (preço-teto e ação)
// -------------------------------------------------------------------------------------------
export function RecommendationDialog({ snapshot, defaults, onClose }: {
  snapshot: PortfolioSnapshot; defaults: { ticker?: string; classKey?: EquityClass } | null; onClose: () => void;
}) {
  return defaults ? <RecommendationInner key={JSON.stringify(defaults)} snapshot={snapshot} defaults={defaults} onClose={onClose} /> : null;
}

function RecommendationInner({ snapshot, defaults, onClose }: {
  snapshot: PortfolioSnapshot; defaults: { ticker?: string; classKey?: EquityClass }; onClose: () => void;
}) {
  const opId = useMemo(() => newOpId(), []);
  const meta = snapshot.meta.find((m) => m.ticker === defaults.ticker);
  const [ticker, setTicker] = useState(defaults.ticker ?? "");
  const [classKey, setClassKey] = useState<EquityClass>(defaults.classKey ?? meta?.classKey ?? "acoes");
  const [ceiling, setCeiling] = useState(toInput(meta?.ceilingPrice));
  const [action, setAction] = useState<RecommendationAction>(meta?.action ?? "comprar");
  const value = { opId, ticker, classKey, ceilingPrice: ceiling.trim() === "" ? "" : toNum(ceiling), action };
  const preview = buildPreview(recommendationInput, value, (v) => planRecommendation(snapshot, v));
  const { pending, run } = useOperation((r) => r.ok && onClose());
  return (
    <Dialog open onClose={onClose} title="Preço-teto e ação do relatório"
      description="Copie do relatório mensal da Dica de Hoje. O plano não compra acima do teto nem papéis marcados para venda."
      footer={<Footer onClose={onClose} pending={pending} disabled={!("plan" in preview)} label="Gravar" onConfirm={() => run(() => recommendationAction(value))} />}
    >
      <div className={ui.formGrid}>
        <Field label="Papel" htmlFor="r-ticker"><Input id="r-ticker" value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} disabled={Boolean(defaults.ticker)} /></Field>
        <Field label="Classe" htmlFor="r-class">
          <Select id="r-class" value={classKey} onChange={(e) => setClassKey(e.target.value as EquityClass)}>
            {EQUITY_CLASSES.map((c) => <option key={c} value={c}>{CLASS_LABEL[c]}</option>)}
          </Select>
        </Field>
        <Field label="Preço-teto (R$)" htmlFor="r-ceiling" hint="Deixe vazio se não houver teto"><Input id="r-ceiling" inputMode="decimal" value={ceiling} onChange={(e) => setCeiling(e.target.value)} autoFocus /></Field>
        <Field label="Ação" htmlFor="r-action">
          <Select id="r-action" value={action} onChange={(e) => setAction(e.target.value as RecommendationAction)}>
            <option value="comprar">Comprar</option>
            <option value="manter">Manter (não comprar mais)</option>
            <option value="vender">Vender</option>
          </Select>
        </Field>
      </div>
      <WritePreview preview={preview} />
    </Dialog>
  );
}

export function ActionBadge({ action }: { action: RecommendationAction }): ReactNode {
  const tone = action === "vender" ? "negative" : action === "manter" ? "warning" : "positive";
  return <Badge tone={tone}>{action}</Badge>;
}

/** Número → texto de campo no formato brasileiro, sem separador de milhar ("12,7"). */
export function toInput(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v) || v === 0) return "";
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 8, useGrouping: false });
}

/** Aceita "1.234,56", "1234,56" e "1234.56". */
export function toNum(v: string): number | undefined {
  const s = v.trim();
  if (!s) return undefined;
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}
