# Milestones (revisados em 19/12/2026)

O plano original (M0 a M8) foi ajustado pelas decisões em `docs/decisions.md`. Principais mudanças: a planilha virou a única fonte da verdade (sem Supabase), o dashboard ganhou visão da carteira e checagem de integridade, e as ações cobrem compra, venda e renda fixa.

| # | Escopo | Status |
|---|---|---|
| M0 | Bootstrap Next.js 16 + TypeScript, ESLint, Vitest, CI | Feito (CI: ver `docs/handoff-cli.md`, o arquivo precisa ser criado pelo CLI) |
| M1 | Motor do plano em funções puras (`src/domain/plan.ts`), limite de renda fixa antes da divisão (ADR-005), unidades inteiras e preço-teto (ADR-006), aporte restante do mês | Feito |
| M2 | ~~Modelo no Supabase~~ → Parser da planilha (`src/domain/parse.ts`) + checagens de integridade | Feito |
| M3 | Gateway Google Sheets (leitura em lote, escrita `USER_ENTERED`, abas do app) + gateway em memória (modo demo) | Feito |
| M4 | ~~Importação de relatório~~ → Tela de Recomendações: pesos lidos da aba `recomendações`, preço-teto e ação editáveis em `app_recomendacoes` | Feito |
| M5 | Dashboard: Visão geral (patrimônio, resultado, alocação × meta, papéis mais abaixo da meta) e Plano do mês interativo | Feito |
| M6 | Ações com prévia, idempotência e checagem otimista: compra, venda, novo título RF, valor de mercado RF, aporte do mês, recomendação | Feito |
| M7 | Autenticação: senha única + cookie assinado, `proxy.ts` + checagem em toda server action | Feito |
| M8 | Acabamento: design system, responsivo, testes de integração do executor, documentação | Feito |
| M9 | Planilha real validada (conta de serviço) + workflow de deploy na Vercel com sincronização das variáveis (`docs/deploy.md`) + revisão mobile | Feito no código; falta cadastrar os secrets no GitHub e o projeto na Vercel |
| M10 | Reserva de oportunidade e fundos de investimento no cálculo das classes | Backlog |
| M11 | Importar relatório mensal (PDF) para preencher pesos e tetos automaticamente | Backlog |
