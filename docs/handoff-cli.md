# Roteiro para o Claude CLI

O código já está versionado no GitHub (`main` de https://github.com/PedroGoya24/Investimentos), em 5 commits por milestone.
Regras do projeto: `CLAUDE.md`. Decisões: `docs/decisions.md`.

## Sincronizar a pasta local com o repositório (uma vez)

A pasta `C:\Projetos\Investimentos` foi preenchida antes de existir o `.git`. Para ligá-la ao repositório sem mexer nos arquivos:

```
git init -b main
git remote add origin https://github.com/PedroGoya24/Investimentos.git
git fetch origin
git reset origin/main
```

O `git reset` (misto) só aponta o HEAD para o remoto. Depois disso, `git status` deve mostrar apenas arquivos que não fazem parte do projeto. Apague-os:

```
src/lib/allocation.ts
src/lib/version.ts
tests/allocation.test.ts
tests/smoke.test.ts
src/app/page.module.css
docs/ci.yml
```

Nunca commite `.env.local` (já está no `.gitignore`).

## Verificação antes de cada commit

```
npm install
npm run lint && npm run typecheck && npm test && npm run build
```

## Próximo milestone

M9 (`docs/milestones.md`): deploy na Vercel com as 4 variáveis do `.env.example`.
