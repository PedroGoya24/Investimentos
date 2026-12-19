# Relatório de validação técnica (19/12/2026)

Revisão sênior do dashboard antes da validação do Pedro. Escopo: corretude das regras, segurança das escritas na planilha, segurança da aplicação e usabilidade.

## Resultado

| Verificação | Resultado |
|---|---|
| Testes (`npm test`) | 39 testes passando: A1/números, parser (com os defeitos reais da planilha), plano, escritas, executor (idempotência, conflito, append-only), criação das abas |
| Tipos (`npm run typecheck`) | Sem erros |
| Lint (`npm run lint`) | Sem avisos |
| Build de produção (`npm run build`) | OK (prerender parcial, `/` e `/login` dinâmicos) |
| `npm audit --omit=dev` | 0 vulnerabilidades (depois de atualizar Next 16.5.3, zod 4 e google-auth-library 11) |
| Fluxo ponta a ponta no navegador | Registrar compra pelo plano → prévia → confirmação → toast → plano recalculado com o aporte restante → histórico. Venda acima da posição bloqueada na prévia. Sem erros no console. |
| Responsivo | Todas as 7 telas sem rolagem horizontal em 390px |

Screenshots (dados fictícios do modo demo) em `docs/screens/`.

## Problemas encontrados na planilha-base ("Plena 2026 - em branco (claude)")

Nada foi corrigido automaticamente. O app mostra cada item na aba **Saúde da planilha**.

1. **Fórmulas sobrescritas na `alocação` (erro).** `alocação!C22` e `alocação!C23` têm `0` digitado no lugar do `SUMIF`. Consequência: o GOAU4 aparece com 0 cotas na `alocação`, embora a `renda variável` registre 52. Correção: copiar a fórmula de `C21` para `C22:C23`.
2. **Coluna K da `alocação` desalinhada (erro de processo).** A lista de papéis (coluna B) é gerada por `UNIQUE` e muda de ordem quando a `renda variável` muda. A coluna K (NOVA QT REALIZADA) é digitada à mão e não acompanha. Hoje K24:K29 estão uma linha abaixo do papel certo (ex.: K26 = 95, que é a quantidade de CAML3, na linha do MULT3). O app não usa a coluna K (ADR-002). Recomendo limpar K19:K43 e registrar compras e vendas pelo app.
3. **Valor digitado como texto (alerta).** `renda fixa e reserva!G40` contém o texto "R$500" em vez do número 500.
4. **Valor de mercado desatualizado (info).** O CDB da caixa 4 só tem valor em julho; a coluna de dezembro está vazia.
5. **Linhas em branco no meio do livro da `renda variável`.** B9:B10 vazias geram uma linha vazia na `alocação`. Não é erro, mas o app sempre lança no fim do livro para não mudar a ordem do `UNIQUE`.

## Decisões de segurança

- Toda server action valida a sessão de novo (`requireSession`), porque no Next 16 ações são endpoints POST públicos; o `proxy.ts` sozinho não basta.
- Entradas validadas com zod no servidor (códigos de papel `[A-Z0-9]{3,12}`, valores positivos com teto, IDs de operação).
- Credenciais só no servidor (`server-only`), nunca no bundle do navegador. Cookie `httpOnly`, `sameSite=lax`, `secure` em produção, assinado com HMAC e comparado em tempo constante.
- Escritas só em células de entrada; nenhuma fórmula da planilha é tocada (ADR-002). Fórmulas só são escritas na aba própria `app_recomendacoes`, com o separador da localidade da planilha.

## Usabilidade: problemas encontrados e corrigidos durante a validação

1. **Plano "andava" depois de cada registro.** Depois de uma compra, a carteira mudava e o plano era recalculado com o aporte cheio, sugerindo outra coisa. Corrigido: o plano usa o aporte restante do mês (aporte − o que o `app_log` registra como executado no mês).
2. **Estouro horizontal no celular** em Plano e Renda fixa, por causa de textos longos com `nowrap`. Corrigido.
3. **"Maiores desvios" mostrava só papéis acima da meta.** Trocado por "Papéis mais abaixo da meta", incluindo os recomendados que ainda não estão na carteira, que são o destino do aporte.
4. **Mensagens de validação técnicas** ("recebeu NaN"). Trocadas por mensagens em português por campo.
5. **Legenda ambígua** ("azul = abaixo da meta" conflitava com a barra azul de Ações). Reescrita.

## Limitações conhecidas (gaps para a validação do Pedro)

- **Não testado com a planilha real.** A leitura e a escrita foram validadas contra um fixture com o mesmo layout. Falta configurar a conta de serviço e rodar uma vez (ver README). Primeiro teste recomendado: uma cópia da planilha.
- **Reserva de oportunidade e fundos de investimento** não entram no cálculo das classes (no perfil "< de 100k" a meta delas é 0%). A aba Saúde avisa se o perfil mudar.
- **Taxa mínima da renda fixa** não é validada: o app mostra a regra, mas a taxa é digitada.
- **Cotações** vêm do `GOOGLEFINANCE` da própria planilha (atraso de até ~20 min).
- **Modo demo** guarda escritas só em memória.
- **Fixture sintético**: valores fictícios, mesmo layout. Nenhum dado real da carteira está no repositório.

## Revisão de 19/12/2026 (noite): deploy e celular

### Deploy
- Novo `.github/workflows/deploy.yml`: CI → conferência dos secrets → envio das 4 variáveis para a Vercel (Production na `main`, Preview da branch `staging`) → build → deploy → checagem de `/login`. Validado com `actionlint` + `shellcheck`, e o laço de envio simulado para os dois ambientes.
- `vercel.json` desliga o deploy automático da integração Git, para o workflow ser o único caminho (evita deploy com variáveis antigas).
- **Correção de funcionamento:** publicado na Vercel sem `SHEET_ID`/`GOOGLE_SERVICE_ACCOUNT_JSON`, o app caía no modo demonstração e aceitava registros numa planilha fictícia, sem aviso (o mesmo sintoma do teste local de hoje). Agora mostra "Configuração incompleta" com o que falta e não lê nem grava nada. `SESSION_SECRET` curto ou ausente também é acusado.
- Erros do Google agora mostram o motivo real (API desativada, permissão, `SHEET_ID`, credencial inválida).

### Celular (390px), problemas encontrados e corrigidos
| Problema | Impacto | Correção |
|---|---|---|
| Comprar/Vender, Atualizar valor e Editar fora da tela (tabela com rolagem horizontal) | Ações inacessíveis sem descobrir a rolagem | Tabelas viram cartões com rótulos; ações numa linha própria |
| Coluna "Falta" cortada na Visão geral; KPIs estourando o cartão | Informação principal ilegível | Cartões empilhados e fonte dos KPIs menor no celular |
| Campos com fonte de 15px | Safari no iPhone dá zoom ao tocar | Campos com 16px e 44px de altura no celular |
| Botões de 28px e seletor de títulos de 30px | Toque impreciso | Mínimo de 40–44px em telas de toque |
| Abas cortadas sem indicação | Abas escondidas | Abas fixas no topo, com degradê e rolagem até a aba ativa |
| Plano: o seletor de títulos empurrava o resultado para baixo | Resultado do plano fora da primeira tela | No celular: aporte → resultado → ajuste de títulos |
| Diálogo: preço como "12.7" e erro antes de digitar | Formato confuso e erro prematuro | Valores em formato brasileiro ("12,7") e dica neutra até preencher; formulário em uma coluna |

Verificação: 48 testes, tipos, lint e build OK; as 7 telas sem rolagem horizontal; venda registrada pelo toque, com o aviso de modo demonstração.
