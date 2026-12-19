# Decisões de arquitetura (ADRs)

Registro das decisões tomadas para o dashboard de aportes. Cada uma tem contexto, decisão e consequência.
Data base: 19/12/2026. Planilha-base: "Plena 2026 - em branco (claude)".

## ADR-001 — A planilha é a única fonte da verdade

**Contexto.** O plano original guardava posições, relatórios e aportes no Supabase e sincronizava com a planilha. Isso cria duas versões que podem divergir.
**Decisão.** Toda a informação de negócio vem da planilha e é escrita nela: posições, metas, renda fixa, aporte do mês, metadados de recomendação e log de operações. O app não tem banco próprio.
**Consequência.** Supabase sai do escopo da v1 (milestone M2 original removido). O app cria duas abas próprias na planilha: `app_log` e `app_recomendacoes`. Se a planilha mudar de layout, o parser acusa o erro em vez de mostrar dados errados.

## ADR-002 — O app só escreve em células de entrada; nunca na aba `alocação`

**Contexto.** Na planilha-base, a aba `alocação` gera a lista de papéis com `UNIQUE('renda variável'!B6:B402)` e coloca ao lado a coluna K (NOVA QT REALIZADA), digitada à mão. Quando a lista anda uma linha, a coluna K fica desalinhada do papel. Isso já aconteceu: K24:K29 estão uma linha abaixo do papel certo. Além disso, C22 e C23 receberam zeros digitados por cima da fórmula `SUMIF`, e por isso o GOAU4 aparece com 0 cotas na `alocação`, embora a `renda variável` registre 52.
**Decisão.** Escritas permitidas, todas em células verdes de entrada:
- `renda variável`: lançamentos de compra e venda, como linhas novas (append-only).
- `renda fixa e reserva`: título novo em linha livre da caixa, e valor de mercado do mês na coluna do mês.
- `alocação!G14`: valor do aporte do mês (única célula da `alocação` que o app toca).
- `app_log` e `app_recomendacoes`: abas do próprio app.
O app nunca escreve em célula com fórmula e nunca usa a coluna K da `alocação`.
**Consequência.** As quantidades são recalculadas pelo app a partir do livro de lançamentos (`renda variável`), do mesmo jeito que o `SUMIF` da planilha. Os preços vêm da coluna G da `alocação` (`GOOGLEFINANCE`), que só é lida.

## ADR-003 — Lançamentos em livro-razão (append-only)

**Contexto.** A planilha soma as linhas de `renda variável` por papel (`SUMIF`). Editar uma linha existente apaga o histórico.
**Decisão.** Compra = linha nova com quantidade positiva e custo total da compra. Venda = linha nova com quantidade negativa e custo negativo igual a `quantidade × preço médio atual`. Assim o preço médio de quem fica não muda, e o lucro ou prejuízo realizado vai para o `app_log`.
**Consequência.** O histórico fica auditável na própria planilha. O preço médio da planilha (`R$ AQUISIÇÃO / QT`) continua correto depois de vendas.

## ADR-004 — Escrita segura: prévia, confirmação, checagem otimista e idempotência

**Decisão.** Toda ação passa por: (1) prévia, que mostra exatamente quais células serão escritas; (2) confirmação explícita; (3) releitura das células de destino logo antes de escrever, abortando se não estiverem mais vazias; (4) ID de operação gerado no cliente e checado no `app_log`, de modo que um envio duplicado não escreve duas vezes; (5) registro no `app_log` depois da escrita.
**Consequência.** Duplo clique, aba aberta duas vezes ou edição manual simultânea não corrompem a planilha.

## ADR-005 — Regra do plano: o limite da renda fixa é aplicado antes da divisão entre classes (decisão pendente do M1)

**Contexto.** Pela regra anterior do M1, o aporte era dividido pela falta de cada classe e só depois o limite de 0,5% por título era aplicado. A renda fixa absorvia quase tudo e devolvia a maior parte como sobra.
**Decisão.** A falta da renda fixa considerada na divisão é a *falta executável*: caixa 1 sem limite; caixas 2, 3 e 4 limitadas a `0,5% do patrimônio pós-aporte × número de títulos novos planejados` (padrão: 1 por caixa, ajustável na tela). O aporte é dividido proporcionalmente às faltas executáveis de todas as classes abaixo da meta.
**Consequência.** O dinheiro que a renda fixa não consegue usar vai para ações, FIIs e internacional, se estiverem abaixo da meta. O que sobrar sem destino dentro das regras aparece como "sobra em caixa", nunca é redistribuído por conta própria.

## ADR-006 — Compras em unidades inteiras e respeito ao preço-teto

**Decisão.** Dentro de cada classe, o orçamento vai para os papéis abaixo da meta da classe (`% do papel × meta da classe`). Cada papel recebe a quantidade inteira que cabe na sua parte; o troco é usado comprando 1 unidade por vez do papel com maior falta que ainda caiba. Papéis marcados "vender" ou com preço acima do teto (`app_recomendacoes`) não recebem compra e aparecem com o motivo.
**Consequência.** O plano é executável na corretora tal como aparece. O troco não usado entra na sobra.

## ADR-007 — Autenticação simples para uso pessoal

**Contexto.** O plano previa Supabase Auth. Com a ADR-001 o app não tem banco, e o uso é de uma pessoa só.
**Decisão.** Senha única em variável de ambiente (`APP_PASSWORD`), sessão em cookie `httpOnly` assinado com HMAC (`SESSION_SECRET`), validade de 7 dias. O `proxy.ts` redireciona para `/login`, e **toda server action valida a sessão de novo**, porque no Next 16 ações são endpoints POST públicos.
**Consequência.** Nenhuma infraestrutura extra. Se no futuro houver mais usuários, troca-se a implementação de `src/server/auth.ts` por Supabase Auth sem mexer nas telas.

## ADR-008 — Modo demonstração

**Decisão.** Sem `GOOGLE_SERVICE_ACCOUNT_JSON` e `SHEET_ID`, o app roda com uma planilha sintética em memória (mesmo layout da planilha-base, valores fictícios) e mostra a faixa "Modo demonstração". As escritas funcionam em memória.
**Consequência.** Dá para validar telas e fluxos sem credenciais. Os testes usam o mesmo fixture. Nenhum dado real da carteira vai para o repositório.

## ADR-009 — Stack de UI sem dependências de componentes

**Decisão.** CSS Modules e tokens CSS próprios (`docs/design-system.md`), sem Tailwind nem biblioteca de componentes. Server Components para leitura; Client Components só onde há interação (diálogos, formulários, simulação do aporte).
**Consequência.** Bundle pequeno e controle total do visual. Os componentes ficam em `src/components/ui`.
