/**
 * ia.js — Controller da aba Suporte IA (ia.html)
 * Depende de: db.js/api.js (dados), js/ui.js (toast), js/auth.js (token)
 *
 * - Monta um RESUMO agregado dos lançamentos (não envia dados crus)
 * - Web:      POST /api/ia/chat (a chave fica no servidor)
 * - Electron: chamada direta à API do Gemini com a chave salva em config
 */
(function () {

var IA_MODEL = 'gemini-3.5-flash-lite';
var iaHistorico = [];   // [{ role: 'user'|'model', text }]

var MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
             'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

function fmt(v) {
  return 'R$ ' + (v || 0).toLocaleString('pt-BR',
    { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

var SYSTEM_PROMPT_LOCAL = [
  'Você é o "Suporte IA" do Financeiro Fácil, um sistema de controle financeiro pessoal.',
  'Responda SEMPRE em português do Brasil, de forma clara, objetiva e amigável.',
  'Baseie suas respostas EXCLUSIVAMENTE nos dados financeiros fornecidos no contexto.',
  'Se um dado necessário não estiver no contexto, diga que não tem essa informação.',
  'Use valores em R$ formatados (ex: R$ 1.234,56).',
  'Quando fizer sentido, cite números específicos dos dados.',
  'Quando perguntarem sobre um mês futuro, faça uma ESTIMATIVA com base na média',
  'mensal da categoria (detalhe por categoria em cada mês), deixando claro que é',
  'uma projeção, e cite quantos meses foram usados no cálculo.',
  'Evite respostas longas demais: prefira listas curtas e diretas.',
  'Você pode dar sugestões práticas de organização e economia, mas não é consultor',
  'de investimentos — evite recomendar ativos específicos.',
  'As respostas podem usar Markdown simples (negrito e listas).'
].join('\n');

// ── CONTEXTO FINANCEIRO (agregado) ─────────────────────────────────────────
async function montarContexto() {
  var trans  = await dbGetAll();
  var contas = await contasGetAll();
  if (!trans || trans.length === 0) return '(Nenhum lançamento registrado ainda.)';

  var porCategoria = {};
  var porMes       = {};
  var porMesCat    = {};   // { '2026-11': { 'Combustível': 500, ... } }
  var porConta     = {};
  var maiores      = [];
  var totalSaida   = 0;
  var totalEntrada = 0;
  var anos         = new Set();

  for (var i = 0; i < trans.length; i++) {
    var t    = trans[i];
    var ano  = t.ano || 's/ano';
    anos.add(String(ano));
    var chaveMes = ano + '-' + (t.mesIdx != null ? t.mesIdx : 0);
    if (!porMes[chaveMes]) porMes[chaveMes] = { saida: 0, entrada: 0 };
    if (!porMesCat[chaveMes]) porMesCat[chaveMes] = {};
    if (t.mov === 'entrada') {
      totalEntrada += t.valor || 0;
      porMes[chaveMes].entrada += t.valor || 0;
      var catE = 'entrada|' + (t.tipo || 'Sem categoria');
      porCategoria[catE] = (porCategoria[catE] || 0) + (t.valor || 0);
    } else {
      totalSaida += t.valor || 0;
      porMes[chaveMes].saida += t.valor || 0;
      var catS = 'saida|' + (t.tipo || 'Sem categoria');
      porCategoria[catS] = (porCategoria[catS] || 0) + (t.valor || 0);
      var nomeCat = t.tipo || 'Sem categoria';
      porMesCat[chaveMes][nomeCat] = (porMesCat[chaveMes][nomeCat] || 0) + (t.valor || 0);
      var cc = t.cartao || 'Sem conta';
      porConta[cc] = (porConta[cc] || 0) + (t.valor || 0);
      maiores.push({ d: t.descricao || '(sem descrição)', c: t.tipo || '',
                     v: t.valor || 0, m: (MESES[t.mesIdx] || '') + '/' + ano });
    }
  }

  var linhas = [];
  linhas.push('Período coberto: anos ' + Array.from(anos).sort().join(', '));
  linhas.push('Total de lançamentos: ' + trans.length);
  linhas.push('Total de entradas: ' + fmt(totalEntrada));
  linhas.push('Total de saídas: ' + fmt(totalSaida));
  linhas.push('Saldo (entradas - saídas): ' + fmt(totalEntrada - totalSaida));

  linhas.push('');
  linhas.push('=== GASTOS POR CATEGORIA (saídas) ===');
  Object.entries(porCategoria)
    .filter(function(e) { return e[0].startsWith('saida|'); })
    .sort(function(a, b) { return b[1] - a[1]; })
    .forEach(function(e) { linhas.push('- ' + e[0].slice(6) + ': ' + fmt(e[1])); });

  var entCats = Object.entries(porCategoria).filter(function(e) { return e[0].startsWith('entrada|'); });
  if (entCats.length) {
    linhas.push('');
    linhas.push('=== ENTRADAS POR CATEGORIA ===');
    entCats.sort(function(a, b) { return b[1] - a[1]; })
      .forEach(function(e) { linhas.push('- ' + e[0].slice(9) + ': ' + fmt(e[1])); });
  }

  linhas.push('');
  linhas.push('=== SAÍDAS POR MÊS ===');
  Object.keys(porMes).sort().forEach(function(k) {
    var parts  = k.split('-');
    var anoK   = parts[0];
    var mesIdx = parseInt(parts[1], 10);
    var m      = porMes[k];
    var nome   = (mesIdx >= 0 && mesIdx < 12) ? MESES[mesIdx] : '?';
    linhas.push('- ' + nome + '/' + anoK + ': saídas ' + fmt(m.saida) + ', entradas ' + fmt(m.entrada));
  });

  linhas.push('');
  linhas.push('=== DETALHE: SAÍDAS POR CATEGORIA EM CADA MÊS ===');
  Object.keys(porMesCat).sort().forEach(function(k) {
    var parts  = k.split('-');
    var anoK   = parts[0];
    var mesIdx = parseInt(parts[1], 10);
    var nome   = (mesIdx >= 0 && mesIdx < 12) ? MESES[mesIdx] : '?';
    var cats   = Object.keys(porMesCat[k]).sort().map(function(c) {
      return c + ': ' + fmt(porMesCat[k][c]);
    });
    linhas.push('- ' + nome + '/' + anoK + ' → ' + cats.join(' | '));
  });

  linhas.push('');
  linhas.push('=== SAÍDAS POR CONTA/CARTÃO ===');
  Object.entries(porConta).sort(function(a, b) { return b[1] - a[1]; })
    .forEach(function(e) { linhas.push('- ' + e[0] + ': ' + fmt(e[1])); });

  linhas.push('');
  linhas.push('=== 10 MAIORES DESPESAS ===');
  maiores.sort(function(a, b) { return b.v - a.v; }).slice(0, 10)
    .forEach(function(g) { linhas.push('- ' + g.d + ' (' + g.c + ', ' + g.m + '): ' + fmt(g.v)); });

  var nomesContas = contas.map(function(c) { return c.nome + ' (' + c.tipo + ')'; });
  if (nomesContas.length) {
    linhas.push('');
    linhas.push('Contas cadastradas: ' + nomesContas.join('; '));
  }

  return linhas.join('\n');
}

// ── CHAMADA À IA ───────────────────────────────────────────────────────────
async function chamarIA(contexto) {
  if (window.__isElectron) {
    // Usa IPC — a chamada à API sai do processo main (Node.js), sem CORS
    var result = await window.electronIA.chamar({
      mensagens: iaHistorico,
      contexto:  contexto
    });
    if (result.erro) throw new Error(result.erro);
    return result.resposta;
  }

  // Modo web — a chave fica no servidor
  var resp = await fetch('/api/ia/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + (window._authToken || localStorage.getItem('ff_token'))
    },
    body: JSON.stringify({ contexto: contexto, mensagens: iaHistorico })
  });
  if (!resp.ok) {
    var msg = 'Erro na requisição';
    try { msg = (await resp.json()).error || msg; } catch (e) { /* ignora */ }
    throw new Error(msg);
  }
  var data = await resp.json();
  return data.resposta;
}

// ── UI ─────────────────────────────────────────────────────────────────────
function renderMsg(role, text) {
  var container = document.getElementById('iaMessages');
  var div    = document.createElement('div');
  div.className = 'ia-msg ' + role;
  var bubble = document.createElement('div');
  bubble.className  = 'ia-bubble';
  bubble.innerHTML  = mdSimples(text);
  div.appendChild(bubble);
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function mostrarDigitando() {
  var container = document.getElementById('iaMessages');
  var div = document.createElement('div');
  div.className = 'ia-msg model ia-typing';
  div.id = 'iaTyping';
  div.innerHTML = '<div class="ia-bubble">Analisando seus lançamentos…</div>';
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function esconderDigitando() {
  var el = document.getElementById('iaTyping');
  if (el) el.remove();
}

// Markdown mínimo: **negrito**, listas "- ", quebras de linha. Escapa HTML.
function mdSimples(text) {
  var esc = String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return esc
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^\s*[-•]\s+(.+)$/gm, '<li>$1</li>')
    .replace(/(<li>[\s\S]*?<\/li>)(?!\s*<li>)/g, '<ul>$1</ul>')
    .replace(/\n/g, '<br>');
}

// ── FUNÇÕES GLOBAIS (chamadas pelos onclicks do HTML) ───────────────────────
window.enviarPergunta = async function () {
  var input   = document.getElementById('iaInput');
  var btn     = document.getElementById('iaBtnEnviar');
  var pergunta = input.value.trim();
  if (!pergunta || btn.disabled) return;

  input.value = '';
  input.style.height = 'auto';
  btn.disabled = true;
  renderMsg('user', pergunta);
  iaHistorico.push({ role: 'user', text: pergunta });
  mostrarDigitando();

  try {
    var contexto = await montarContexto();
    var resposta = await chamarIA(contexto);
    esconderDigitando();
    renderMsg('model', resposta);
    iaHistorico.push({ role: 'model', text: resposta });
  } catch (err) {
    esconderDigitando();
    renderMsg('model', '⚠️ ' + err.message);
    toast(err.message, true);
  } finally {
    btn.disabled = false;
    input.focus();
  }
};

window.usarSugestao = function (btn) {
  document.getElementById('iaInput').value = btn.textContent;
  window.enviarPergunta();
};

window.salvarChaveIA = async function () {
  var key = document.getElementById('iaApiKey').value.trim();
  if (!key) return toast('Informe a chave da API.', true);
  await window.electronIA.setKey(key);
  toast('Chave salva!');
};

// ── INICIALIZAÇÃO ──────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async function () {
  var input = document.getElementById('iaInput');
  input.addEventListener('input', function () {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  });

  if (window.__isElectron) {
    document.getElementById('keyCard').style.display = 'block';
    var key = await window.electronIA.getKey();
    if (key) document.getElementById('iaApiKey').value = key;
  } else {
    try {
      var resp = await fetch('/api/ia/status', {
        headers: { 'Authorization': 'Bearer ' + (window._authToken || localStorage.getItem('ff_token')) }
      });
      var st = await resp.json();
      if (!st.ok) {
        renderMsg('model', '⚠️ A IA ainda não está configurada no servidor. ' +
          'O administrador precisa definir a variável de ambiente GEMINI_API_KEY ' +
          '(no Fly.io: flyctl secrets set GEMINI_API_KEY=...).');
      }
    } catch (e) { /* servidor offline — deixar tentar mesmo assim */ }
  }
});

})(); // fim do IIFE
