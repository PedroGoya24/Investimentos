# Design system "Caderno"

Visual de caderno de anotações financeiras: fundo de papel, tinta escura, números em serifa e um verde-escuro como cor de ação. Pensado para leitura densa de números, sem distração.

## Princípios

1. **Número primeiro.** Valores usam algarismos tabulares (`font-variant-numeric: tabular-nums`) e a serifa do sistema nos destaques. Alinhamento à direita nas tabelas.
2. **Cor tem significado.** Cada classe de ativo tem uma cor fixa. Verde e vermelho só para resultado (ganho/perda). Âmbar para "acima da meta / atenção", azul para "abaixo da meta / informação".
3. **Nada é gravado sem prévia.** Todo diálogo de escrita mostra as células exatas que serão alteradas.
4. **Funciona no celular.** Todas as telas cabem em 390px sem rolagem horizontal (tabelas rolam dentro do próprio cartão).
5. **Claro e escuro.** Os tokens trocam com `prefers-color-scheme`.

## Tokens (`src/app/globals.css`)

| Grupo | Tokens |
|---|---|
| Superfícies | `--bg`, `--surface`, `--surface-2`, `--surface-sunken`, `--border`, `--border-strong` |
| Texto | `--ink`, `--ink-2` (secundário), `--ink-3` (apoio), `--ink-inverse` |
| Ação | `--accent`, `--accent-hover`, `--accent-soft` |
| Estados | `--positive(-soft)`, `--negative(-soft)`, `--warning(-soft)`, `--info(-soft)` |
| Classes | `--c-acoes`, `--c-fiis`, `--c-internacional`, `--c-rendaFixa`, `--c-position`, `--c-reserva`, `--c-cripto` |
| Tipografia | `--font-sans` (UI), `--font-serif` (títulos e valores), `--font-mono` (intervalos A1); escala `--text-xs` … `--text-2xl` |
| Espaço | base 4px: `--s-1` (4) … `--s-10` (40) |
| Forma | `--radius-sm/md/lg`, `--shadow-1/2`, `--focus` (anel de foco), `--ease` |

Regra: componentes nunca usam cor literal; sempre um token.

## Componentes (`src/components/ui`)

| Componente | Uso |
|---|---|
| `Button` | `primary` (uma ação principal por área), `secondary`, `ghost` (ações de linha), `danger` (venda). Tamanho `sm` em tabelas. `loading` desabilita e mostra spinner. |
| `Card` | Agrupador de conteúdo com título, subtítulo e ação opcional. `flush` para tabelas e listas encostadas na borda. |
| `Badge` | Rótulo curto. Tons: `neutral`, `positive`, `negative`, `warning`, `info`, `accent`. `dot` = cor da classe. |
| `Stat` | KPI: rótulo em caixa alta, valor em serifa, dica. |
| `Field` + `Input`/`Select` | Rótulo, dica e erro acessíveis (`role="alert"`). `Input large` para o valor do aporte. |
| `AllocationBar` | Barra do peso atual, faixa clara para "depois do aporte" e traço preto para a meta. Sempre com `aria-label` descritivo. |
| `Dialog` | `<dialog>` nativo: foco preso, `Esc` fecha, clique fora fecha. Rodapé com Cancelar + ação. |
| `WritePreview` | Lista as células (A1) e os valores que serão gravados. Obrigatório em todo diálogo de escrita. |
| `Table` | Tabela com rolagem horizontal própria; classe `r` alinha números à direita. |
| `Banner` | Aviso em linha (modo demo, sobra em caixa, abas faltando). |
| `Toast` | Resultado de uma escrita: verde = gravado, vermelho = não gravado (com o motivo). |
| `EmptyState` | Estado vazio com orientação do próximo passo. |

## Padrões de interação

- **Escrita em 3 passos:** abrir diálogo já preenchido pelo plano → ajustar ao que foi executado na corretora → confirmar vendo a prévia. O botão fica desabilitado enquanto a entrada for inválida, e a mensagem explica o motivo.
- **Simulação sem efeito colateral:** o valor do aporte e o número de títulos por caixa recalculam o plano na hora, no navegador. Gravar o aporte na planilha é uma ação separada.
- **Navegação por URL:** cada aba é `/?tab=…`, então dá para favoritar e o botão voltar funciona.
- **Carregamento:** esqueleto imediato (Suspense) enquanto a planilha é lida.
