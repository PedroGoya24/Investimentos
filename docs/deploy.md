# Deploy na Vercel

Quem publica é o workflow `.github/workflows/deploy.yml`. Ele roda o CI, copia as variáveis de ambiente dos secrets do GitHub para a Vercel e só então faz o deploy:

| Branch | Ambiente na Vercel | Ambiente no GitHub |
|---|---|---|
| `main` | Production | `production` |
| `staging` | Preview (variáveis do ambiente Preview da Vercel; só a staging publica preview) | `staging` |

O deploy automático da integração Git da Vercel fica desligado (`vercel.json` → `git.deploymentEnabled: false`). Assim não há dois deploys disputando, nem deploy com variáveis antigas.

## Configuração (uma vez)

### 1. Projeto na Vercel
1. Em vercel.com → **Add New → Project**, importe `PedroGoya24/Investimentos` (framework: Next.js). Não precisa cadastrar variáveis: o workflow faz isso.
2. **Settings → General**: copie o **Project ID**. Em **Team/Account Settings → General**, copie o **ID** da conta (é o `VERCEL_ORG_ID`).
3. **Account Settings → Tokens**: crie um token com acesso a esse projeto (`VERCEL_TOKEN`).

### 2. Ambientes e secrets no GitHub
No repositório: **Settings → Environments**, crie `production` e `staging`.

Secrets comuns (em **Settings → Secrets and variables → Actions → Repository secrets**):

| Secret | Valor |
|---|---|
| `VERCEL_TOKEN` | token do passo 1.3 |
| `VERCEL_ORG_ID` | ID da conta Vercel |
| `VERCEL_PROJECT_ID` | ID do projeto |

Secrets por ambiente (em cada Environment → **Add secret**):

| Secret | `production` | `staging` |
|---|---|---|
| `SHEET_ID` | planilha real | a cópia "(claude)", para testar sem risco |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | conteúdo inteiro do JSON da conta de serviço | o mesmo |
| `APP_PASSWORD` | sua senha | pode ser a mesma |
| `SESSION_SECRET` | ≥ 32 caracteres aleatórios | outro valor |

Gerar o `SESSION_SECRET`: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

A planilha precisa estar compartilhada com o `client_email` da conta de serviço como **Editor**.

### 3. Primeiro deploy
Faça push na `staging` (ou rode **Actions → Deploy → Run workflow**). O resumo do job mostra a URL publicada.

### Quem pode ser o autor do commit (plano Hobby)
No plano Hobby da Vercel só é aceito o deploy cujo **commit mais recente** tem como autor o dono da conta (`TEAM_ACCESS_REQUIRED`). Commits feitos pela automação/Claude ficam no histórico, mas o último commit enviado à `staging` ou `main` precisa ser feito pelo dono, com o e-mail da conta cadastrado no GitHub. Fluxo: o Claude deixa as mudanças prontas, o dono faz `git pull`, aplica, commita e dá push. Merge pelo botão do GitHub também vale, pois o autor do merge é quem clicou.

## Segurança
- Os valores vão para a Vercel pela entrada padrão da CLI, marcados como *sensitive*: não aparecem no log nem podem ser lidos de volta no painel.
- O workflow falha antes do deploy se faltar algum secret, se o `SESSION_SECRET` for curto ou se o JSON da conta de serviço for inválido.
- Publicado na Vercel sem configuração completa, o app não cai no modo demonstração: mostra quais variáveis faltam e não lê nem grava nada (`ALLOW_DEMO=true` libera o demo, se um dia for útil).
- Previews da Vercel podem exigir login da Vercel (Deployment Protection). Isso se soma à senha do app.

## Atualizar uma variável
Mude o secret no GitHub e rode **Actions → Deploy → Run workflow** na branch desejada. Não edite as variáveis direto no painel da Vercel: o próximo deploy sobrescreve.
