/**
 * dashboard.js — Controller do Dashboard (dashboard.html)
 * Depende de: db.js, js/utils.browser.js, Chart.js (global)
 */

const CARTOES = [];
let _contas = [];
let carteiraNomes = new Set();
let _cats   = [];
let allTransacoes = [];
let charts = {};

async function carregarCats() { _cats = await catsGetAll(); }

function corTipo(tipo, mov) {
  const cat = _cats.find(c => c.nome === tipo && c.mov === mov) || _cats.find(c => c.nome === tipo);
  return cat ? cat.cor : '#94a3b8';
}

// Cores dos eixos/legendas dos gráficos conforme o tema atual
function coresTema() {
  const cs = getComputedStyle(document.documentElement);
  const v = n => (cs.getPropertyValue(n) || '').trim();
  return {
    grid:   v('--chart-grid')   || '#2d3148',
    tick:   v('--chart-tick')   || '#94a3b8',
    legend: v('--chart-legend') || '#e2e8f0',
    border: v('--chart-border') || '#1a1d27',
  };
}

async function init() {
  _contas = await contasGetAll();
  carteiraNomes = new Set(_contas.filter(c => c.tipo === 'carteira').map(c => c.nome));
  const labelEl = document.getElementById('cardCarteiraLabel');
  if (labelEl) labelEl.textContent = carteiraNomes.size > 0 ? [...carteiraNomes].join(', ') : 'Carteira';
  await carregarCats();
  const cartaoSel = document.getElementById('cartaoSelect');
  cartaoSel.innerHTML = '<option value="todos">Todos</option>' +
    _contas.map(c => '<option value="' + c.nome + '">' + c.nome + '</option>').join('');

  CARTOES.length = 0;
  _contas.filter(c => c.tipo === 'cartao').forEach(c => CARTOES.push(c.nome));
  if (CARTOES.length === 0) _contas.forEach(c => CARTOES.push(c.nome));

  allTransacoes = await dbGetAll();

  if (allTransacoes.length === 0) {
    document.getElementById('emptyState').style.display = 'flex';
    return;
  }

  const anosDisp = [...new Set(allTransacoes.map(t => t.ano).filter(Boolean))].sort((a,b) => b - a);
  const selAno = document.getElementById('anoSelect');
  anosDisp.forEach(a => { const opt = document.createElement('option'); opt.value = a; opt.textContent = a; selAno.appendChild(opt); });
  const anoAtual = new Date().getFullYear();
  if (anosDisp.includes(anoAtual)) selAno.value = anoAtual;

  const mesesPresentes = [...new Set(allTransacoes.map(t => t.mesIdx))].sort((a,b) => a - b);
  const sel = document.getElementById('mesSelect');
  mesesPresentes.forEach(idx => { const opt = document.createElement('option'); opt.value = idx; opt.textContent = MESES_PT[idx]; sel.appendChild(opt); });
  const mesAtual = new Date().getMonth();
  sel.value = mesesPresentes.includes(mesAtual) ? mesAtual : mesesPresentes[mesesPresentes.length - 1];

  document.getElementById('dashboard').style.display = 'block';
  renderDashboard();

  sel.addEventListener('change', renderDashboard);
  cartaoSel.addEventListener('change', renderDashboard);
  selAno.addEventListener('change', renderDashboard);

  document.querySelector('nav a[href="dashboard.html"]').addEventListener('click', function(e) {
    e.preventDefault();
    const agora = new Date();
    const selMes = document.getElementById('mesSelect');
    const selAnoEl = document.getElementById('anoSelect');
    const mesesOpts = [...selMes.options].map(o => parseInt(o.value));
    selMes.value = mesesOpts.includes(agora.getMonth()) ? agora.getMonth() : mesesOpts[mesesOpts.length - 1];
    const anosOpts = [...selAnoEl.options].map(o => parseInt(o.value));
    selAnoEl.value = anosOpts.includes(agora.getFullYear()) ? agora.getFullYear() : (anosOpts[1] || -1);
    document.getElementById('cartaoSelect').value = 'todos';
    renderDashboard();
  });
}

function renderDashboard() {
  const mesIdx       = parseInt(document.getElementById('mesSelect').value);
  const anoFiltro    = parseInt(document.getElementById('anoSelect').value);
  const cartaoFiltro = document.getElementById('cartaoSelect').value;

  let filtrado = allTransacoes;
  if (mesIdx !== -1)            filtrado = filtrado.filter(t => t.mesIdx === mesIdx);
  if (anoFiltro !== -1)         filtrado = filtrado.filter(t => (t.ano||0) === anoFiltro);
  if (cartaoFiltro !== 'todos') filtrado = filtrado.filter(t => t.cartao === cartaoFiltro);

  const semCarteira = filtrado.filter(t => !carteiraNomes.has(t.cartao));
  renderOrcamento(mesIdx, anoFiltro, cartaoFiltro);
  renderCards(semCarteira, mesIdx, anoFiltro);
  renderDonut(semCarteira);
  renderBarCartoes(mesIdx, anoFiltro);
  renderColunasCategorias(semCarteira);
  renderLinhas();
  renderSaldo(anoFiltro);
  renderTabela(filtrado);
}

function renderOrcamento(mesIdx, anoFiltro, cartaoFiltro) {
  const secEl   = document.getElementById('orcamentoSection');
  const listaEl = document.getElementById('orcamentoLista');
  const resEl   = document.getElementById('orcamentoResumo');
  if (!secEl || !listaEl || !resEl) return;

  const catsComMeta = _cats.filter(c => (c.mov || 'saida') === 'saida' && (c.orcamentoMensal || 0) > 0);
  if (catsComMeta.length === 0) {
    secEl.style.display = 'none';
    return;
  }

  let base = allTransacoes.filter(t => (t.mov || 'saida') === 'saida' && !t.isPrevisao);
  if (mesIdx !== -1)            base = base.filter(t => t.mesIdx === mesIdx);
  if (anoFiltro !== -1)         base = base.filter(t => (t.ano || 0) === anoFiltro);
  if (cartaoFiltro !== 'todos') base = base.filter(t => t.cartao === cartaoFiltro);

  const mesesNoFiltro = mesIdx !== -1
    ? 1
    : Math.max(1, new Set(allTransacoes.filter(t => anoFiltro === -1 || (t.ano || 0) === anoFiltro).map(t => t.mesIdx)).size);

  const itens = catsComMeta.map(cat => {
    const previsto = (cat.orcamentoMensal || 0) * mesesNoFiltro;
    const realizado = base.filter(t => t.tipo === cat.nome).reduce((s, t) => s + t.valor, 0);
    const pct = previsto > 0 ? (realizado / previsto) * 100 : 0;
    const corBarra = pct >= 100 ? '#ef4444' : pct >= 80 ? '#f59e0b' : '#22c55e';
    return { nome: cat.nome, previsto, realizado, pct, corBarra };
  })
    .filter(item => item.realizado > 0)
    .sort((a, b) => b.pct - a.pct);

  if (itens.length === 0) {
    secEl.style.display = 'none';
    return;
  }

  const totalPrev = itens.reduce((s, x) => s + x.previsto, 0);
  const totalReal = itens.reduce((s, x) => s + x.realizado, 0);
  const pctGeral  = totalPrev > 0 ? Math.round((totalReal / totalPrev) * 100) : 0;

  resEl.textContent = 'Realizado (sem previsão): ' + fmt(totalReal) + ' de ' + fmt(totalPrev) + ' (' + pctGeral + '%)' +
    (mesIdx === -1 ? ' · acumulado no período (' + mesesNoFiltro + ' ' + (mesesNoFiltro === 1 ? 'mês' : 'meses') + ')' : '');

  listaEl.innerHTML = itens.map(item => {
    const largura = Math.min(100, Math.round(item.pct * 10) / 10);
    const diff = item.previsto - item.realizado;
    const statusTxt = diff >= 0 ? 'Resta ' + fmt(diff) : 'Excedido em ' + fmt(Math.abs(diff));
    return '<div>' +
      '<div style="display:flex;justify-content:space-between;font-size:.85rem;margin-bottom:.25rem">' +
        '<strong>' + item.nome + '</strong>' +
        '<span>' + fmt(item.realizado) + ' / ' + fmt(item.previsto) + ' (' + Math.round(item.pct) + '%) · <span style="color:var(--muted)">' + statusTxt + '</span></span>' +
      '</div>' +
      '<div style="height:8px;border-radius:999px;background:rgba(148,163,184,.2);overflow:hidden">' +
        '<div style="height:100%;width:' + largura + '%;background:' + item.corBarra + ';border-radius:999px"></div>' +
      '</div>' +
    '</div>';
  }).join('');

  secEl.style.display = 'block';
}

function renderCards(semCarteira, mesIdx, anoFiltro) {
  const entradas = semCarteira.filter(t => t.mov === 'entrada').reduce((s,t) => s + t.valor, 0);
  const saidas   = semCarteira.filter(t => (t.mov||'saida') === 'saida').reduce((s,t) => s + t.valor, 0);
  const saldo    = entradas - saidas;
  const label    = mesIdx === -1 ? 'todos os meses' : MESES_PT[mesIdx];

  document.getElementById('cardEntradas').textContent    = fmt(entradas);
  document.getElementById('cardEntradasSub').textContent = label;
  document.getElementById('cardSaidas').textContent      = fmt(saidas);
  document.getElementById('cardSaidasSub').textContent   = label;
  const saldoEl = document.getElementById('cardSaldo');
  saldoEl.textContent = fmt(Math.abs(saldo));
  saldoEl.className   = 'value ' + (saldo >= 0 ? 'positive' : 'negative');

  let base = allTransacoes.filter(t => (t.mov||'saida') === 'saida' && !carteiraNomes.has(t.cartao));
  if (mesIdx    !== -1) base = base.filter(t => t.mesIdx === mesIdx);
  if (anoFiltro !== -1) base = base.filter(t => (t.ano||0) === anoFiltro);

  const totalCartoes = base.filter(t => { const conta = _contas.find(c => c.nome === t.cartao); return conta && conta.tipo === 'cartao'; })
                           .reduce((s,t) => s + t.valor, 0);
  document.getElementById('cardCartoes').textContent = fmt(totalCartoes);

  const porTipo = {};
  semCarteira.filter(t => (t.mov||'saida') === 'saida').forEach(t => { porTipo[t.tipo] = (porTipo[t.tipo]||0) + t.valor; });
  const sorted = Object.entries(porTipo).sort((a,b) => b[1] - a[1]);
  if (sorted.length) {
    document.getElementById('cardMaiorCat').textContent    = sorted[0][0];
    document.getElementById('cardMaiorCatVal').textContent = fmt(sorted[0][1]);
  }
  calcularCarteira(mesIdx, anoFiltro);
}

function calcularCarteira(mesIdx, anoFiltro) {
  const { saldo, mesLimite } = calcularSaldoCarteira(allTransacoes, mesIdx, anoFiltro, carteiraNomes);
  const ano = anoFiltro !== -1 ? anoFiltro : null;
  const el = document.getElementById('cardCarteira');
  el.textContent = fmt(Math.abs(saldo));
  el.className   = 'value ' + (saldo >= 0 ? 'positive' : 'negative');
  document.getElementById('cardCarteiraSub').textContent = 'ate ' + MESES_PT[mesLimite] + (ano ? '/' + ano : '');
}

function renderDonut(semCarteira) {
  const saidas = semCarteira.filter(t => (t.mov || 'saida') === 'saida');
  const porTipo = {};
  saidas.forEach(t => {
    porTipo[t.tipo] = (porTipo[t.tipo] || 0) + t.valor;
  });

  const totalGeral = saidas.reduce((acc, t) => acc + t.valor, 0);
  const top10 = Object.entries(porTipo)
    .filter(([, valor]) => valor > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const labels = top10.map(([nome]) => nome);
  const valores = top10.map(([, valor]) => valor);
  const cores = top10.map(([nome]) => corTipo(nome, 'saida'));
  const tema = coresTema();

  const formatPct = valor => {
    if (!totalGeral) return '0,0%';
    return ((valor / totalGeral) * 100).toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }) + '%';
  };

  if (charts.donut) charts.donut.destroy();

  charts.donut = new Chart(document.getElementById('chartDonut'), {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: valores,
        backgroundColor: cores,
        borderWidth: 2,
        borderColor: tema.border,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'right',
          labels: {
            color: tema.legend,
            font: { size: 12 },
            padding: 12,
            generateLabels(chart) {
              const baseLabels = Chart.overrides.doughnut.plugins.legend.labels.generateLabels(chart);
              return baseLabels.map((item, idx) => {
                const valor = valores[idx] ?? 0;
                return {
                  ...item,
                  text: `${labels[idx]} (${formatPct(valor)})`,
                };
              });
            },
          },
        },
        tooltip: {
          callbacks: {
            label: ctx => {
              const valor = Number(ctx.raw) || 0;
              return ` ${ctx.label}: ${fmt(valor)} (${formatPct(valor)})`;
            },
          },
        },
      },
    },
  });
}

function renderBarCartoes(mesIdx, anoFiltro) {
  let base = allTransacoes.filter(t => (t.mov||'saida') === 'saida' && !carteiraNomes.has(t.cartao));
  if (mesIdx !== -1)    base = base.filter(t => t.mesIdx === mesIdx);
  if (anoFiltro !== -1) base = base.filter(t => (t.ano||0) === anoFiltro);

  const itensComValor = CARTOES
    .map(nome => {
      const total = base.filter(t => t.cartao === nome).reduce((s, t) => s + t.valor, 0);
      const conta = _contas.find(x => x.nome === nome);
      const cor   = conta ? conta.cor : '#94a3b8';
      return { nome, total, cor };
    })
    .filter(item => item.total > 0);

  const tema = coresTema();
  if (charts.bar) charts.bar.destroy();
  charts.bar = new Chart(document.getElementById('chartCartoes'), {
    type: 'bar',
    data: {
      labels: itensComValor.map(i => i.nome),
      datasets: [{
        label: 'Total (R$)',
        data: itensComValor.map(i => i.total),
        backgroundColor: itensComValor.map(i => i.cor),
        borderRadius: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => fmt(ctx.raw) } } },
      scales: {
        x: { ticks: { color: tema.tick }, grid: { color: tema.grid } },
        y: { ticks: { color: tema.tick, callback: v => 'R$ ' + v.toLocaleString('pt-BR') }, grid: { color: tema.grid } },
      },
    },
  });
}

function renderColunasCategorias(semCarteira) {
  const saidas = semCarteira.filter(t => (t.mov || 'saida') === 'saida');
  const porTipo = {};
  saidas.forEach(t => {
    porTipo[t.tipo] = (porTipo[t.tipo] || 0) + t.valor;
  });

  // Apenas categorias com valor > 0, ordenadas da maior para a menor
  const itens = Object.entries(porTipo)
    .filter(([, total]) => total > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([nome, total]) => ({
      nome,
      total,
      cor: corTipo(nome, 'saida'),
    }));

  const canvas = document.getElementById('chartCategoriasColunas');
  const wrap = canvas.parentElement;
  if (wrap) {
    wrap.style.height = Math.max(320, itens.length * 26) + 'px';
  }

  const tema = coresTema();
  if (charts.categoriasColunas) charts.categoriasColunas.destroy();
  charts.categoriasColunas = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: itens.map(i => i.nome),
      datasets: [{
        label: 'Total (R$)',
        data: itens.map(i => i.total),
        backgroundColor: itens.map(i => i.cor),
        borderRadius: 6,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ' ' + fmt(ctx.raw),
          },
        },
      },
      scales: {
        x: {
          ticks: {
            color: tema.tick,
            callback: v => 'R$ ' + v.toLocaleString('pt-BR'),
          },
          grid: { color: tema.grid },
        },
        y: {
          ticks: {
            color: tema.tick,
            autoSkip: false,
          },
          grid: { color: tema.grid },
        },
      },
    },
  });
}

function renderLinhas() {
  const mesesPresentes = [...new Set(allTransacoes.map(t => t.mesIdx))].sort((a,b) => a - b);
  const datasets = CARTOES.map(c => {
    const conta = _contas.find(x => x.nome === c);
    const cor = conta ? conta.cor : '#94a3b8';
    return { label: c, data: mesesPresentes.map(m => allTransacoes.filter(t => t.cartao === c && t.mesIdx === m && (t.mov||'saida') === 'saida').reduce((s,t) => s + t.valor, 0)), borderColor: cor, backgroundColor: cor + '33', tension: 0.4, fill: true, pointRadius: 4, pointBackgroundColor: cor, pointBorderColor: coresTema().border };
  });
  const tema = coresTema();
  if (charts.linhas) charts.linhas.destroy();
  charts.linhas = new Chart(document.getElementById('chartLinhas'), {
    type: 'line',
    data: { labels: mesesPresentes.map(i => MESES_PT[i].substring(0, 3)), datasets },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: tema.legend } }, tooltip: { callbacks: { label: ctx => ' ' + ctx.dataset.label + ': ' + fmt(ctx.raw) } } }, scales: { x: { ticks: { color: tema.tick }, grid: { color: tema.grid } }, y: { ticks: { color: tema.tick, callback: v => 'R$ ' + v.toLocaleString('pt-BR') }, grid: { color: tema.grid } } } },
  });
}

function renderSaldo(anoFiltro) {
  const ano = anoFiltro !== -1 ? anoFiltro : null;
  const mesesPresentes = [...new Set(allTransacoes.filter(t => !carteiraNomes.has(t.cartao) && (ano === null || (t.ano||0) === ano)).map(t => t.mesIdx))].sort((a,b) => a - b);
  const labels   = mesesPresentes.map(i => MESES_PT[i].substring(0, 3));
  const entradas = mesesPresentes.map(m => allTransacoes.filter(t => t.mov === 'entrada' && t.mesIdx === m && !carteiraNomes.has(t.cartao) && (ano === null || (t.ano||0) === ano)).reduce((s,t) => s + t.valor, 0));
  const saidas   = mesesPresentes.map(m => allTransacoes.filter(t => (t.mov||'saida') === 'saida' && t.mesIdx === m && !carteiraNomes.has(t.cartao) && (ano === null || (t.ano||0) === ano)).reduce((s,t) => s + t.valor, 0));
  const lancCarteira = allTransacoes.filter(t => carteiraNomes.has(t.cartao) && t.mesIdx === 0 && (ano === null || (t.ano||0) === ano));
  let acum = lancCarteira.reduce((s,t) => t.mov === 'entrada' ? s + t.valor : s - t.valor, 0);
  const carteira = mesesPresentes.map((m, i) => { acum += entradas[i] - saidas[i]; return Math.round(acum * 100) / 100; });

  if (charts.saldo) charts.saldo.destroy();
  const tema = coresTema();
  charts.saldo = new Chart(document.getElementById('chartSaldo'), {
    type: 'bar',
    data: { labels, datasets: [
      { label: 'Entradas', data: entradas, backgroundColor: '#22c55e88', borderColor: '#22c55e', borderWidth: 1, borderRadius: 4 },
      { label: 'Saidas',   data: saidas,   backgroundColor: '#ef444488', borderColor: '#ef4444', borderWidth: 1, borderRadius: 4 },
      { label: carteiraNomes.size > 0 ? [...carteiraNomes].join(', ') : 'Carteira', data: carteira, type: 'line', borderColor: '#22c55e', backgroundColor: '#22c55e18', tension: 0.4, fill: true, pointRadius: 5, pointBackgroundColor: '#22c55e', pointBorderColor: tema.border, yAxisID: 'y' },
    ]},
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: tema.legend } }, tooltip: { callbacks: { label: ctx => ' ' + ctx.dataset.label + ': ' + fmt(ctx.raw) } } }, scales: { x: { ticks: { color: tema.tick }, grid: { color: tema.grid } }, y: { ticks: { color: tema.tick, callback: v => 'R$ ' + v.toLocaleString('pt-BR') }, grid: { color: tema.grid } } } },
  });
}

function renderTabela(filtrado) {
  const sorted = [...filtrado].sort((a,b) => { const mA = a.mov||'saida', mB = b.mov||'saida'; if (mA !== mB) return mA === 'entrada' ? -1 : 1; return b.valor - a.valor; }).slice(0, 100);
  document.getElementById('tabelaBody').innerHTML = sorted.map(t => {
    const cor = corTipo(t.tipo, t.mov||'saida');
    const mov = t.mov||'saida';
    const vc  = mov === 'entrada' ? 'var(--green)' : 'var(--red)';
    const badgePrev = t.isPrevisao
      ? ' <span class="badge" style="background:#f59e0b22;color:#f59e0b;font-size:.7rem;margin-left:.35rem">Previsão</span>'
      : '';

    return '<tr><td>' + (mov === 'entrada' ? 'E' : 'S') + '</td><td>' + t.cartao + '</td><td>' + (t.ano||'-') + '</td><td>' + t.mes + '</td><td>' + t.descricao + badgePrev + '</td>' +
      '<td><span class="badge" style="background:' + cor + '22;color:' + cor + '">' + t.tipo + '</span></td>' +
      '<td>' + (t.venc||'-') + '</td><td style="text-align:right;font-weight:600;color:' + vc + '">' + fmt(t.valor) + '</td></tr>';
  }).join('');
}

// ── INIT ──────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
updateNavUser();
  init();

  // Re-renderiza os gráficos quando o tema muda (cores de eixos/legendas)
  window.onThemeChange = function () {
    const dash = document.getElementById('dashboard');
    if (dash && dash.style.display === 'block') renderDashboard();
  };
});
