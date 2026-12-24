# Financeiro Fácil — AGENTS.md

Sistema de controle financeiro pessoal multi-usuário (v5.0.8). Dois modos de execução:

- **Desktop (Electron):** `npm start` → `electron .` → carrega `index.html`, persistência via IndexedDB (`js/db.js`)
- **Web/API (Express):** `npm run web` → `node server/index.js` → porta 3000, persistência via SQLite (`server/database.js`)

## Comandos úteis

| Comando | O que faz |
|---|---|
| `npm install` | Instala dependências (requer Node 22+, veja `.node-version`) |
| `npm start` | Inicia app Electron (desktop) |
| `npm run web` | Inicia servidor Express na porta 3000 (variável `PORT`) |
| `npm test` | Roda todos os testes (vitest, `tests/**/*.test.mjs`, ambiente node) |
| `npm run test:watch` | Modo watch do vitest |
| `npm run dist` | Build portátil Windows (electron-builder, x64) |
| `npm run dist-installer` | Build instalador NSIS Windows |

## Pontos que agents costumam errar

- **Node 22+ obrigatório.** `server/database.js` usa `node:sqlite` (API experimental, sem compilação nativa). Não instale `better-sqlite3`.
- **Duas camadas de persistência — altere sempre nos dois lados.** IndexedDB no cliente (`js/db.js`) e SQLite no servidor (`server/database.js`), com schemas equivalentes (`users`, `transacoes`, `contas`, `categorias`, `config`). Se mudar uma tabela, coluna ou constante padrão (contas/categorias), atualize **ambos**: `js/db.js`, `server/database.js` e `server/seed.js`. Alterar só um deles quebra o outro modo de execução.
- **`data/` não é commitado.** Está no `.gitignore` (contém o SQLite `.db`). Em produção o volume persistente monta em `/app/data` (Docker/Fly/Render). Não adicione `data/` ao repositório.
- **`JWT_SECRET` obrigatório em produção.** `server/middleware.js` lê `process.env.JWT_SECRET`; há fallback apenas para dev. Render gera automaticamente via `render.yaml`.
- **Pasta bloqueada no servidor.** `server/index.js` retorna 403 para caminhos `/server`, `/node_modules`, `/data`, `/tests`, `/Backup`, `/.git`, `/.vscode`.
- **IA (Gemini).** Chave salva localmente em `app.getPath('userData')/gemini_key.txt` (não commitada). Modelo e endpoint hardcoded em `main.js`.

## Regras críticas

- **Paridade cliente ↔ backend.** Toda mudança de esquema, validação ou regra de negócio deve ser espelhada em ambos os lados: camada cliente (`js/db.js`, `js/db-adapter.js`) e backend (`server/database.js`, `server/routes/`). Alterar só um lado quebra o outro modo de execução.
- **Rode os testes após regras de negócio.** Depois de alterar `js/lancamentos.js`, `js/dashboard.js` ou `js/utils.js`, execute `npx vitest run` (ou `npm test`) antes de commitar.
- **Nunca toque arquivos de dados reais.** Não leia nem altere `data/financeiro.db`, `Backup/*.json` nem `Financeiro - *.csv`. São dados sensíveis do usuário e estão gitignorado por motivo.

## Testes

- Vitest, ambiente **node** (não navegador). Testes importam módulos de `js/` diretamente.
- `npm test` roda tudo (`npx vitest run`). Não há lint, typecheck nem formatter configurados.

## Build / Deploy

- `dist/` é gitignorado e contém executáveis Windows gerados pelo electron-builder (alvos: portable + NSIS).
- Docker: `node:22-slim`, `CMD ["node", "server/index.js"]`, expõe 3000, volume em `/app/data`.
- CI (`.github/workflows/fly-deploy.yml`): deploy no Fly.io (app `financeiro-facil`, região `gru`) em push para `main`/`master`, usando segredo `FLY_API_TOKEN`.
- Render (`render.yaml`): blueprint, requer plano Starter para disco persistente; no plano Free os dados são perdidos a cada restart.

## Gitignorado (não está no repo)

CSVs de exemplo, `generate-ico.js`, imagens, `Backup/`, `data/`, `node_modules/`, `dist/`.

## Referências

Nenhum `README.md`, `CLAUDE.md` ou `opencode.json` existe neste repositório.
