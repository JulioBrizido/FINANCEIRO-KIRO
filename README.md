# Financeiro Fácil

Sistema de controle financeiro pessoal multi-usuário (v5.0.8) com dois modos de execução:

- **Desktop (Electron):** `npm start` → carrega `src/html/index.html`, persistência via IndexedDB (`src/js/db.js`)
- **Web/API (Express):** `npm run web` → servidor na porta 3000, persistência via SQLite (`src/server/database.js`)

---

## Primeiros passos

```bash
npm install        # requer Node 22+ (veja .node-version)
npm start          # abre o app Electron (desktop)
npm run web        # inicia o servidor Express (http://localhost:3000)
```

---

## Scripts disponíveis

| Comando | O que faz |
|---|---|
| `npm install` | Instala dependências (Node 22+) |
| `npm start` | Inicia o app Electron |
| `npm run web` | Inicia o servidor Express na porta 3000 |
| `npm test` | Roda todos os testes (Vitest, ambiente node) |
| `npm run test:watch` | Modo watch do Vitest |
| `npm run dist` | Gera executável **portátil** Windows (x64) |
| `npm run dist-installer` | Gera **instalador NSIS** Windows (com atalhos) |

Os artefatos de build ficam em `dist/` e não são commitados.

---

## Estrutura de pastas

```
src/
  html/     — Páginas da interface (login, dashboard, config, conferência, IA)
  css/      — Folhas de estilo por página
  js/       — Frontend (IndexedDB, UI, utils, API, lançamentos, etc.)
  server/   — Backend Express + rotas + banco SQLite
tests/      — Testes Vitest (ambiente node)
database/   — CSVs de exemplo/importação (não commitados)
data/       — Banco SQLite local (não commitado)
dist/       — Builds do Electron (não commitados)
```

---

## Regras críticas

- **Paridade cliente ↔ backend.** Toda mudança de esquema, validação ou regra de negócio deve ser espelhada em ambos os lados: camada cliente (`src/js/db.js`, `src/js/db-adapter.js`) e backend (`src/server/database.js`, `src/server/routes/`). Alterar só um lado quebra o outro modo de execução.
- **Rode os testes após regras de negócio.** Depois de alterar `src/js/lancamentos.js`, `src/js/dashboard.js` ou `src/js/utils.js`, execute `npx vitest run` (ou `npm test`) antes de commitar.
- **Nunca toque arquivos de dados reais.** Não leia nem altere `data/financeiro.db`, `database/*.csv` nem `Backup/*.json`. São dados sensíveis do usuário e estão gitignorado por motivo.

---

## Testes

Vitest, ambiente **node** (não navegador). Os testes importam módulos de `src/js/` diretamente.

```bash
npm test        # roda todos os testes (npx vitest run)
```

Não há lint, typecheck nem formatter configurados.

---

## Build / Deploy

- **Electron (Windows):** `npm run dist` (portable) ou `npm run dist-installer` (NSIS)
- **Docker:** `node:22-slim`, `CMD ["node", "src/server/index.js"]`, expõe 3000, volume em `/app/data`
- **Fly.io:** CI em `.github/workflows/fly-deploy.yml` (deploy em push para `main`/`master`, segredo `FLY_API_TOKEN`)
- **Render:** blueprint em `render.yaml` (requer plano Starter para disco persistente; no plano Free os dados são perdidos a cada restart)

---

## Variáveis de ambiente

- `PORT` — porta do servidor Express (padrão: 3000)
- `JWT_SECRET` — obrigatório em produção para assinar tokens de autenticação (Render gera automaticamente)



## Build do Electron (Windows)

O projeto usa electron-builder para gerar artefatos de distribuição para Windows.
Comando	O que gera
- npm run dist	Executável portátil (x64), sem instalação, pasta dist/
- npm run dist-installer	Instalador NSIS (com atalho no menu Iniciar e área de trabalho), pasta dist/

Os builds já gerados ficam em dist/ (ex: Financeiro Fácil Setup 5.0.8.exe, Financeiro Fácil 5.0.8.exe) e são gitignorado — não são commitados no repositório.

A configuração de build está em package.json (campo build): produto "Financeiro Fácil", ícone icon.ico, alvo portable + NSIS, arquivos incluídos: main.js, preload.js, HTMLs, db.js, ícones, css/**/*, js/**/*.
