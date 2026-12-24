/**
 * config.js — Controller da aba Configurações (config.html)
 * Depende de: db.js, js/ui.js
 */

const TIPO_LABEL = { cartao: '💳 Cartão', carteira: '👛 Carteira', conta: '🏦 Conta', outro: '📁 Outro' };

let editandoId    = null;
let catEditandoId = null;

// ── CONTAS — FORM ─────────────────────────────────────────────────────────

function onTipoChange() {
  const tipo = document.getElementById('fTipo').value;
  document.getElementById('grupoDiasCartao').style.display = tipo === 'cartao' ? 'block' : 'none';
}

function limparForm() {
  editandoId = null;
  document.getElementById('formTitle').textContent = 'Nova Conta / Cartão';
  document.getElementById('fNome').value     = '';
  document.getElementById('fTipo').value     = 'cartao';
  document.getElementById('fCor').value      = '#6c63ff';
  document.getElementById('fDiaVenc').value  = '';
  document.getElementById('fDiaFech').value  = '';
  document.getElementById('btnCancelar').style.display = 'none';
  onTipoChange();
}

async function salvar() {
  const nome      = document.getElementById('fNome').value.trim();
  const tipo      = document.getElementById('fTipo').value;
  const cor       = document.getElementById('fCor').value;
  const diaVenc   = tipo === 'cartao' ? parseInt(document.getElementById('fDiaVenc').value) || null : null;
  const diaFech   = tipo === 'cartao' ? parseInt(document.getElementById('fDiaFech').value) || null : null;
  if (!nome) return toast('Informe o nome da conta.', true);
  const todas = await contasGetAll();
  const dup = todas.find(c => c.nome.toLowerCase() === nome.toLowerCase() && c.id !== editandoId);
  if (dup) return toast('Já existe uma conta com esse nome.', true);
  const dados = { nome, tipo, cor, diaVencimento: diaVenc, diaFechamento: diaFech };
  if (editandoId !== null) { await contasUpdate({ id: editandoId, ...dados }); toast('Conta atualizada!'); }
  else { await contasAdd(dados); toast('Conta adicionada!'); }
  limparForm();
  await renderLista();
}

async function editar(id) {
  const todas = await contasGetAll();
  const c = todas.find(x => x.id === id);
  if (!c) return;
  editandoId = id;
  document.getElementById('formTitle').textContent = '✏️ Editar: ' + c.nome;
  document.getElementById('fNome').value     = c.nome;
  document.getElementById('fTipo').value     = c.tipo;
  document.getElementById('fCor').value      = c.cor || '#6c63ff';
  document.getElementById('fDiaVenc').value  = c.diaVencimento || '';
  document.getElementById('fDiaFech').value  = c.diaFechamento || '';
  document.getElementById('btnCancelar').style.display = 'inline-block';
  onTipoChange();
  document.querySelectorAll('.conta-item').forEach(el => el.classList.toggle('editando', parseInt(el.dataset.id) === id));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function excluir(id, nome) {
  abrirModal('Excluir conta', 'Excluir "' + nome + '"? Os lançamentos não serão apagados.',
    async () => { await contasDelete(id); toast('"' + nome + '" removida.'); if (editandoId === id) limparForm(); await renderLista(); });
}

async function renderLista() {
  const contas = await contasGetAll();
  const el = document.getElementById('contaList');
  if (contas.length === 0) { el.innerHTML = '<p style="color:var(--muted);font-size:.9rem">Nenhuma conta cadastrada.</p>'; return; }
  el.innerHTML = contas.map(c => {
    const label = TIPO_LABEL[c.tipo] || c.tipo;
    const cor   = c.cor || '#94a3b8';
    let infoCartao = '';
    if (c.tipo === 'cartao' && (c.diaVencimento || c.diaFechamento)) {
      const partes = [];
      if (c.diaVencimento) partes.push('Venc. dia ' + c.diaVencimento);
      if (c.diaFechamento) partes.push('Fecha dia ' + c.diaFechamento);
      infoCartao = '<span class="conta-dias">' + partes.join(' · ') + '</span>';
    }
    return '<div class="conta-item" data-id="' + c.id + '">' +
      '<div class="conta-dot" style="background:' + cor + '"></div>' +
      '<span class="conta-nome">' + c.nome + '</span>' +
      '<span class="conta-tipo">' + label + '</span>' +
      infoCartao +
      '<button class="btn-icon" title="Editar"  onclick="editar(' + c.id + ')">✏️</button>' +
      '<button class="btn-icon" title="Excluir" onclick="excluir(' + c.id + ', \'' + c.nome.replace(/'/g,"\\'") + '\')">🗑️</button>' +
    '</div>';
  }).join('');
}

// ── CATEGORIAS ────────────────────────────────────────────────────────────

function onCatMovChange() {
  const mov = document.getElementById('cMov').value;
  document.getElementById('grupoCatOrcamento').style.display = mov === 'saida' ? '' : 'none';
}

function catLimparForm() {
  catEditandoId = null;
  document.getElementById('catFormTitle').textContent = 'Nova Categoria';
  document.getElementById('cNome').value      = '';
  document.getElementById('cMov').value       = 'saida';
  document.getElementById('cCor').value       = '#6c63ff';
  document.getElementById('cOrcamento').value = '';
  document.getElementById('catBtnCancelar').style.display = 'none';
  onCatMovChange();
  document.querySelectorAll('.conta-item[data-cat-id]').forEach(el => el.classList.remove('editando'));
}

async function catSalvar() {
  const nome = document.getElementById('cNome').value.trim();
  const mov  = document.getElementById('cMov').value;
  const cor  = document.getElementById('cCor').value;
  const orcVal = parseFloat(document.getElementById('cOrcamento').value);
  const orcamentoMensal = (mov === 'saida' && !Number.isNaN(orcVal) && orcVal > 0)
    ? Math.round(orcVal * 100) / 100
    : null;

  if (!nome) return toast('Informe o nome da categoria.', true);
  const todas = await catsGetAll();
  const dup = todas.find(c => c.nome.toLowerCase() === nome.toLowerCase() && c.mov === mov && c.id !== catEditandoId);
  if (dup) return toast('Já existe essa categoria para ' + (mov === 'saida' ? 'Saída' : 'Entrada') + '.', true);

  const dados = { nome, mov, cor, orcamentoMensal };
  if (catEditandoId !== null) {
    const anterior = todas.find(c => c.id === catEditandoId);
    const nomeAntigo = anterior ? anterior.nome : null;
    const movAntigo  = anterior ? (anterior.mov || 'saida') : mov;

    await catsUpdate({ id: catEditandoId, ...dados });

    let atualizados = 0;
    if (nomeAntigo && nomeAntigo !== nome && typeof dbGetAll === 'function' && typeof dbUpdate === 'function') {
      const lancamentos = await dbGetAll();
      const afetados = lancamentos.filter(t => (t.mov || 'saida') === movAntigo && t.tipo === nomeAntigo);
      for (const t of afetados) {
        await dbUpdate({ ...t, tipo: nome });
        atualizados++;
      }
    }

    toast(atualizados > 0
      ? 'Categoria atualizada e ' + atualizados + ' lançamento' + (atualizados === 1 ? '' : 's') + ' renomeado' + (atualizados === 1 ? '' : 's') + '!'
      : 'Categoria atualizada!');
  } else {
    await catsAdd(dados);
    toast('Categoria adicionada!');
  }
  catLimparForm();
  await renderCats();
}

async function catEditar(id) {
  const todas = await catsGetAll();
  const c = todas.find(x => x.id === id);
  if (!c) return;
  catEditandoId = id;
  document.getElementById('catFormTitle').textContent = '✏️ Editar: ' + c.nome;
  document.getElementById('cNome').value      = c.nome;
  document.getElementById('cMov').value       = c.mov;
  document.getElementById('cCor').value       = c.cor || '#6c63ff';
  document.getElementById('cOrcamento').value = c.orcamentoMensal ?? '';
  document.getElementById('catBtnCancelar').style.display = 'inline-block';
  onCatMovChange();
  document.querySelectorAll('.conta-item[data-cat-id]').forEach(el => el.classList.toggle('editando', parseInt(el.dataset.catId) === id));
  document.getElementById('catFormTitle').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function catExcluir(id, nome) {
  abrirModal('Excluir categoria', 'Excluir "' + nome + '"? Os lançamentos não serão apagados.',
    async () => { await catsDelete(id); toast('"' + nome + '" removida.'); if (catEditandoId === id) catLimparForm(); await renderCats(); });
}

function renderCatItem(c) {
  const cor = c.cor || '#94a3b8';
  const nomeEsc = String(c.nome || '').replace(/'/g, "\\'");
  const valorNum = Number(c.orcamentoMensal);
  const temOrc = c.mov === 'saida' && !Number.isNaN(valorNum) && valorNum > 0;
  const valorFmt = temOrc
    ? (typeof fmt === 'function'
        ? fmt(valorNum)
        : valorNum.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
    : '';
  const badgeOrc = temOrc
    ? '<span class="conta-dias" style="margin-left:auto;margin-right:.5rem">Meta: ' + valorFmt + '/mês</span>'
    : '';

  return '<div class="conta-item" data-cat-id="' + c.id + '">' +
    '<div class="conta-dot" style="background:' + cor + '"></div>' +
    '<span class="conta-nome">' + c.nome + '</span>' +
    badgeOrc +
    '<button class="btn-icon" title="Editar"  onclick="catEditar(' + c.id + ')">✏️</button>' +
    '<button class="btn-icon" title="Excluir" onclick="catExcluir(' + c.id + ', \'' + nomeEsc + '\')">🗑️</button>' +
  '</div>';
}

async function renderCats() {
  const todas = await catsGetAll();
  const elS = document.getElementById('catListSaida');
  const elE = document.getElementById('catListEntrada');
  const saidas   = todas.filter(c => c.mov === 'saida');
  const entradas = todas.filter(c => c.mov === 'entrada');
  elS.innerHTML = saidas.length   ? saidas.map(renderCatItem).join('')   : '<p style="color:var(--muted);font-size:.9rem">Nenhuma categoria de saída.</p>';
  elE.innerHTML = entradas.length ? entradas.map(renderCatItem).join('') : '<p style="color:var(--muted);font-size:.9rem">Nenhuma categoria de entrada.</p>';
}

function confirmarRestaurarPadroes() {
  abrirModal('Restaurar padrões', 'Isso vai substituir todas as contas e categorias atuais pelas padrão do sistema.',
    async () => { await restaurarPadroes(); toast('Contas e categorias padrão restauradas!'); await renderLista(); await renderCats(); });
}

// ── BACKUP / IMPORTAR / LIMPAR ────────────────────────────────────────────

function confirmarLimparConfig() {
  abrirModal('Limpar todos os dados',
    'Isso vai apagar TODOS os lançamentos, contas e categorias permanentemente.',
    async () => {
      await limparTudo();
      toast('Dados apagados.');
      await renderLista();
      await renderCats();
    });
}

async function handleImportConfig(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const n = await importarJSON(file);
    toast(n.transacoes + ' lançamentos, ' + n.contas + ' contas, ' + n.categorias + ' categorias e ' + (n.config || 0) + ' entradas de conferência importados!');
    await renderLista();
    await renderCats();
  } catch (err) { toast('Erro: ' + err.message, true); }
  e.target.value = '';
}

// ── INIT ──────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  updateNavUser();
  onCatMovChange();
  renderLista();
  renderCats();
});
