# Caderno de aportes

Dashboard pessoal para a carteira Dica de Hoje. A **planilha do Google Sheets é a fonte da verdade**: o app lê a planilha, mostra para onde vai o aporte do mês e grava compras, vendas e renda fixa de volta nela, sempre com prévia e confirmação.

![Plano do mês](docs/screens/plano.png)

## O que o app faz

| Aba | Para quê |
|---|---|
| Visão geral | Patrimônio, resultado da renda variável, alocação por classe × meta, papéis mais abaixo da meta |
| Plano do mês | Simula o aporte e mostra as ordens (quantidades inteiras), a renda fixa por caixa e o que fica em caixa, com o motivo |
| Carteira | Posições por classe (qtd, PM, cotação, resultado, peso × meta) com Comprar e Vender |
| Renda fixa | Títulos por caixa, rendimento e atualização do valor de mercado do mês |
| Recomendações | Pesos do relatório, preço-teto e ação (comprar, manter, vender) |
| Saúde da planilha | Inconsistências encontradas na planilha (fórmula sobrescrita, divergência entre abas, valor em texto…) |
| Histórico | Tudo o que o app gravou (aba `app_log`) |

Regras de negócio e decisões: [`docs/decisions.md`](docs/decisions.md). Design system: [`docs/design-system.md`](docs/design-system.md). Validação: [`docs/validation-report.md`](docs/validation-report.md).

## Rodar localmente

```bash
npm install
npm run dev
```

Sem variáveis de ambiente, o app abre em **modo demonstração** (planilha fictícia em memória). Abra http://localhost:3000.

## Conectar a planilha real

1. No Google Cloud, crie um projeto, ative a **Google Sheets API** e crie uma **conta de serviço**. Baixe a chave JSON.
2. Na planilha, clique em Compartilhar e adicione o `client_email` da conta de serviço como **Editor**.
3. Copie `.env.example` para `.env.local` e preencha:
   - `SHEET_ID`: trecho da URL entre `/d/` e `/edit`.
   - `GOOGLE_SERVICE_ACCOUNT_JSON`: o JSON inteiro em uma linha (ou em base64).
   - `APP_PASSWORD` e `SESSION_SECRET`: obrigatórios com a planilha real.
4. `npm run dev`, entre com a senha e abra **Saúde da planilha** → **Criar abas do app na planilha**. Isso cria `app_log` e `app_recomendacoes` e cadastra os papéis recomendados com a fórmula de cotação.

> Recomendo fazer o primeiro teste numa **cópia** da planilha.

## Deploy (Vercel)

Publicado pelo GitHub Actions: o workflow copia as variáveis dos secrets do GitHub para a Vercel e faz o deploy. `main` vai para produção e `staging` para preview. Configuração passo a passo em [`docs/deploy.md`](docs/deploy.md).

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm test` | Testes (Vitest) |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm run build` | Build de produção |

## Estrutura

```
src/domain/       regras puras: layout da planilha, parser, plano, escritas (testadas)
src/server/       acesso ao Google Sheets, executor seguro, autenticação
src/fixtures/     planilha fictícia (modo demo e testes)
src/components/   design system (ui/) e telas (dashboard/)
src/app/          páginas, server actions, login
src/proxy.ts      exige login em todas as rotas
docs/             decisões, design system, milestones, validação, roteiro do CLI
```

O app organiza as regras da carteira, mas a decisão de investir é sua.
