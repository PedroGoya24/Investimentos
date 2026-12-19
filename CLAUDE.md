# Instruções para o Claude CLI neste repositório

@AGENTS.md

## Contexto
App pessoal do Pedro: dashboard de aportes da carteira Dica de Hoje. A planilha do Google Sheets é a única fonte da verdade.
Leia antes de mudar qualquer coisa: `docs/decisions.md` (ADRs), `docs/milestones.md`, `docs/validation-report.md`.

## Regras invioláveis
- Nunca escreva em célula com fórmula nem na aba `alocação`, exceto `alocação!G14` (ADR-002).
- Compras e vendas são linhas novas no fim do livro da `renda variável` (ADR-003). Nunca edite linhas antigas.
- Toda escrita passa por `executePlan` (prévia, idempotência pelo `app_log`, checagem otimista). Não chame o gateway direto a partir de telas ou actions.
- Toda server action começa por `requireSession()`.
- Coordenadas da planilha só em `src/domain/layout.ts`.
- Regras de negócio ficam em `src/domain/` como funções puras, com teste em `tests/`.
- UI usa só os tokens e componentes de `docs/design-system.md`. Textos em português do Brasil.
- Nenhum dado real da carteira no repositório: testes usam `src/fixtures/demo-workbook.ts`.

## Deploy
Só pelo workflow `deploy.yml` (ver `docs/deploy.md`). Variáveis vêm dos secrets do GitHub; não edite no painel da Vercel.

## Antes de cada commit
`npm run lint && npm run typecheck && npm test && npm run build` precisam passar.

## Commits
Mensagens em português, prefixadas pelo milestone (ex.: `M6: ...`). Terminar com:
```
Co-Authored-By: Claude <noreply@anthropic.com>
```
