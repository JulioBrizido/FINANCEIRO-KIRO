/**
 * db.js — camada de dados compartilhada (IndexedDB)
 * Banco: "financeiro" v3
 * Stores: "transacoes" | "contas" | "categorias" | "config"
 *
 * SEED: os dados padrão são inseridos UMA ÚNICA VEZ no onupgradeneeded,
 * dentro da mesma transação de upgrade. Nunca são inseridos automaticamente
 * em nenhuma outra situação — nem ao navegar entre páginas, nem ao reabrir.
 */

const DB_NAME    = 'financeiro';
const DB_VERSION = 4;  // v4: seed no upgrade, adiciona store "config"
const STORE        = 'transacoes';
const STORE_CONTAS = 'contas';
const STORE_CATS   = 'categorias';
const STORE_CONFIG = 'config';

// ── DADOS PADRÃO ──────────────────────────────────────────────────────────

const CATS_PADRAO = [
  { nome: 'Casa',          mov: 'saida',   cor: '#6c63ff' },
  { nome: 'Mercado',       mov: 'saida',   cor: '#22c55e' },
  { nome: 'Restaurante',   mov: 'saida',   cor: '#ef4444' },
  { nome: 'Lazer',         mov: 'saida',   cor: '#f59e0b' },
  { nome: 'Saúde',         mov: 'saida',   cor: '#38bdf8' },
  { nome: 'Roupa',         mov: 'saida',   cor: '#06b6d4' },
  { nome: 'Carro',         mov: 'saida',   cor: '#64748b' },
  { nome: 'Padaria',       mov: 'saida',   cor: '#84cc16' },
  { nome: 'Escola',        mov: 'saida',   cor: '#0ea5e9' },
  { nome: 'Festa',         mov: 'saida',   cor: '#ec4899' },
  { nome: 'Outros',        mov: 'saida',   cor: '#94a3b8' },
  { nome: 'Salário',       mov: 'entrada', cor: '#22c55e' },
  { nome: 'Aluguel',       mov: 'entrada', cor: '#34d399' },
  { nome: 'Repasse',       mov: 'entrada', cor: '#6ee7b7' },
  { nome: 'Férias',        mov: 'entrada', cor: '#fbbf24' },
  { nome: 'Empréstimo',    mov: 'entrada', cor: '#94a3b8' },
  { nome: 'Outros',        mov: 'entrada', cor: '#64748b' },
];

const CONTAS_PADRAO = [
  { nome: 'Bradesco', tipo: 'cartao',   cor: '#c92e2e' },
  { nome: 'Nubank',   tipo: 'cartao',   cor: '#942f76' },
  { nome: 'Itaú',     tipo: 'cartao',   cor: '#f59e0b' },
  { nome: 'Sicredi',  tipo: 'cartao',   cor: '#006324' },
  { nome: 'Carteira', tipo: 'carteira', cor: '#22c55e' },
  { nome: 'Fixo',     tipo: 'conta',    cor: '#94a3b8' },
];

// ── ABRIR BANCO ───────────────────────────────────────────────────────────

function abrirDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = e => {
      const db     = e.target.result;
      const oldVer = e.oldVersion;
      const tx     = e.target.transaction; // transação de upgrade

      // Store transações (v1)
      if (!db.objectStoreNames.contains(STORE)) {
        const s = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        s.createIndex('mesIdx', 'mesIdx', { unique: false });
        s.createIndex('cartao', 'cartao', { unique: false });
        s.createIndex('tipo',   'tipo',   { unique: false });
      }

      // Store contas (v2) — semeia padrões na criação
      if (!db.objectStoreNames.contains(STORE_CONTAS)) {
        const sc = db.createObjectStore(STORE_CONTAS, { keyPath: 'id', autoIncrement: true });
        CONTAS_PADRAO.forEach(c => sc.add(c));
      }

      // Store categorias (v3) — semeia padrões na criação
      if (!db.objectStoreNames.contains(STORE_CATS)) {
        const sk = db.createObjectStore(STORE_CATS, { keyPath: 'id', autoIncrement: true });
        CATS_PADRAO.forEach(c => sk.add(c));
      }

      // Store config (v4) — chave/valor para flags internas
      if (!db.objectStoreNames.contains(STORE_CONFIG)) {
        db.createObjectStore(STORE_CONFIG, { keyPath: 'chave' });
      }
    };

    req.onsuccess = e => resolve(e.target.result);
    req.onerror   = e => reject(e.target.error);
  });
}

// ── HELPERS INTERNOS ─────────────────────────────────────────────────────

function _getAll(db, store) {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = e => resolve(e.target.result);
    req.onerror   = e => reject(e.target.error);
  });
}

function _add(db, store, obj) {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).add(obj);
    req.onsuccess = e => resolve(e.target.result);
    req.onerror   = e => reject(e.target.error);
  });
}

// ── CRUD TRANSAÇÕES ───────────────────────────────────────────────────────

async function dbGetAll() {
  const db = await abrirDB();
  return _getAll(db, STORE);
}

async function dbAdd(transacao) {
  const db = await abrirDB();
  return _add(db, STORE, transacao);
}

async function dbUpdate(transacao) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readwrite');
    const req = tx.objectStore(STORE).put(transacao);
    req.onsuccess = e => resolve(e.target.result);
    req.onerror   = e => reject(e.target.error);
  });
}

async function dbDelete(id) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readwrite');
    const req = tx.objectStore(STORE).delete(id);
    req.onsuccess = () => resolve();
    req.onerror   = e => reject(e.target.error);
  });
}

// ── LIMPAR / RESTAURAR ────────────────────────────────────────────────────

// Apaga absolutamente tudo — transações, contas e categorias
async function limparTudo() {
  const db = await abrirDB();
  for (const store of [STORE, STORE_CONTAS, STORE_CATS]) {
    await new Promise((resolve, reject) => {
      const tx  = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).clear();
      req.onsuccess = () => resolve();
      req.onerror   = e => reject(e.target.error);
    });
  }
}

// Substitui contas e categorias pelos valores padrão
async function restaurarPadroes() {
  const db = await abrirDB();
  for (const store of [STORE_CONTAS, STORE_CATS]) {
    await new Promise((resolve, reject) => {
      const tx  = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).clear();
      req.onsuccess = () => resolve();
      req.onerror   = e => reject(e.target.error);
    });
  }
  for (const c of CONTAS_PADRAO) await _add(db, STORE_CONTAS, c);
  for (const c of CATS_PADRAO)   await _add(db, STORE_CATS, c);
}

// ── CRUD CONTAS ───────────────────────────────────────────────────────────

async function contasGetAll() {
  const db = await abrirDB();
  return _getAll(db, STORE_CONTAS);
}

async function contasAdd(conta) {
  const db = await abrirDB();
  return _add(db, STORE_CONTAS, conta);
}

async function contasUpdate(conta) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE_CONTAS, 'readwrite');
    const req = tx.objectStore(STORE_CONTAS).put(conta);
    req.onsuccess = e => resolve(e.target.result);
    req.onerror   = e => reject(e.target.error);
  });
}

async function contasDelete(id) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE_CONTAS, 'readwrite');
    const req = tx.objectStore(STORE_CONTAS).delete(id);
    req.onsuccess = () => resolve();
    req.onerror   = e => reject(e.target.error);
  });
}

// ── CRUD CATEGORIAS ───────────────────────────────────────────────────────

async function catsGetAll() {
  const db = await abrirDB();
  return _getAll(db, STORE_CATS);
}

async function catsAdd(cat) {
  const db = await abrirDB();
  return _add(db, STORE_CATS, cat);
}

async function catsUpdate(cat) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE_CATS, 'readwrite');
    const req = tx.objectStore(STORE_CATS).put(cat);
    req.onsuccess = e => resolve(e.target.result);
    req.onerror   = e => reject(e.target.error);
  });
}

async function catsDelete(id) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE_CATS, 'readwrite');
    const req = tx.objectStore(STORE_CATS).delete(id);
    req.onsuccess = () => resolve();
    req.onerror   = e => reject(e.target.error);
  });
}

// ── CONFIG (chave/valor) ──────────────────────────────────────────────────

async function configGet(chave) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE_CONFIG, 'readonly');
    const req = tx.objectStore(STORE_CONFIG).get(chave);
    req.onsuccess = e => resolve(e.target.result ? e.target.result.valor : null);
    req.onerror   = e => reject(e.target.error);
  });
}

// Lista todas as entradas de config: [{ chave, valor }]
async function configGetAll() {
  const db = await abrirDB();
  return _getAll(db, STORE_CONFIG);
}

async function configSet(chave, valor) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE_CONFIG, 'readwrite');
    const req = tx.objectStore(STORE_CONFIG).put({ chave, valor });
    req.onsuccess = () => resolve();
    req.onerror   = e => reject(e.target.error);
  });
}

// ── EXPORT / IMPORT JSON ──────────────────────────────────────────────────

async function exportarJSON() {
  const dados  = await dbGetAll();
  const contas = await contasGetAll();
  const cats   = await catsGetAll();
  const confEntries = await configGetAll();
  const config = {};
  for (const e of confEntries) config[e.chave] = e.valor;
  const payload = { transacoes: dados, contas, categorias: cats, config };
  const blob  = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url   = URL.createObjectURL(blob);
  const a     = document.createElement('a');
  a.href      = url;
  a.download  = `financeiro_backup_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// Remapeia as chaves do estado de conferência (ids antigos → novos)
function remapConf(valor, idMap) {
  try {
    const estado = JSON.parse(valor);
    const novo = {};
    for (const [k, v] of Object.entries(estado)) {
      novo[idMap[k] !== undefined ? String(idMap[k]) : k] = v;
    }
    return JSON.stringify(novo);
  } catch {
    return valor; // não é JSON válido: mantém como está
  }
}

async function importarJSON(arquivo) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async e => {
      try {
        const raw        = JSON.parse(e.target.result);
        const transacoes = Array.isArray(raw) ? raw : (raw.transacoes  || []);
        const contas     = Array.isArray(raw) ? []  : (raw.contas      || []);
        const categorias = Array.isArray(raw) ? []  : (raw.categorias  || []);
        const config     = raw.config || {};

        // Importa transações guardando o mapeamento id antigo → novo
        const idMap = {};
        for (const t of transacoes) {
          const { id, ...s } = t;
          const novoId = await dbAdd(s);
          idMap[id] = novoId;
        }
        for (const c of contas)      { const { id, ...s } = c; await contasAdd(s); }
        for (const c of categorias)  { const { id, ...s } = c; await catsAdd(s); }

        // Importa config (conferência) com ids remapeados
        let confCount = 0;
        for (const [chave, valor] of Object.entries(config)) {
          const v = chave.startsWith('conf:') ? remapConf(valor, idMap) : valor;
          await configSet(chave, v);
          confCount++;
        }

        resolve({ transacoes: transacoes.length, contas: contas.length, categorias: categorias.length, config: confCount });
      } catch(err) { reject(err); }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(arquivo);
  });
}
