/**
 * whatsnew.js — modal "Novidades da versão", mostrado na abertura do app
 * quando a versão em execução é mais recente que a última vista pelo usuário.
 *
 * Comportamento:
 *  - Aparece UMA vez por sessão (não a cada troca de aba).
 *  - Se o usuário marcar "Não mostrar novamente" e fechar, a versão fica
 *    gravada e o modal só volta quando uma versão nova for liberada.
 *  - Se fechar sem marcar, mostra novamente na próxima abertura do app.
 *
 * Ao liberar uma nova versão:
 *  1. Atualize APP_VERSION abaixo (junto com package.json / preload.js).
 *  2. Atualize o array NOVIDADES com as mudanças da nova versão.
 */

(function () {
  var APP_VERSION = '5.0.7';

  var NOVIDADES = [
    'Dashboard: Novo gráfico de Orçamento mensal - Previsto vs Realizado',
    'Configurações: campo para valor de previsão por categoria de saída',
    'Lançamentos: Lançamento do tipo cartão de crédito ajustam automaticamente o mês, ano e dia de vencimento',
    'Configurações: campos de vencimento e fechamento de fatura disponíveis no cadastro de cartões de crédito',
    'Conferência: Nova área de Carteira com saldo acumulado do mês anterior como entrada ou saída, permitindo projetar o saldo real do mês',
    'Lançamentos: Opção de Previsão nos lançamentos para desconsiderar do que já foi realizado',
  ];

  var CHAVE = 'novidades:v' + APP_VERSION;

  function versaoAtual() {
    return window.appVersion || APP_VERSION;
  }

  function jaVistoNestaVersao() {
    // Config: IndexedDB no desktop / banco do usuário no servidor
    return Promise.resolve()
      .then(function () {
        if (typeof configGet === 'function') {
          return configGet('novidades:ultima').then(function (v) {
            if (v === versaoAtual()) return true;
            return configGet(CHAVE).then(function (v2) { return v2 === '1'; });
          });
        }
        return null;
      })
      .catch(function () { return null; })
      .then(function (visto) {
        if (visto === true) return true;
        // Fallback: localStorage
        try { return localStorage.getItem('ff_novidades') === versaoAtual(); } catch (e) { return false; }
      });
  }

  function salvarNaoMostrar() {
    try { localStorage.setItem('ff_novidades', versaoAtual()); } catch (e) { /* ignora */ }
    try {
      if (typeof configSet === 'function') {
        configSet('novidades:ultima', versaoAtual());
        configSet(CHAVE, '1');
      }
    } catch (e) { /* ignora */ }
  }

  function montarModal() {
    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay open';
    overlay.id = 'novidadesOverlay';

    var lista = NOVIDADES.map(function (n, i) {
      return '<li style="display:flex;gap:.6rem;align-items:flex-start;margin-bottom:.6rem;color:var(--text);font-size:.92rem;line-height:1.4">' +
        '<span style="flex-shrink:0;width:22px;height:22px;border-radius:50%;background:var(--accent);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700">' + (i + 1) + '</span>' +
        '<span>' + n + '</span></li>';
    }).join('');

    var modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML =
      '<h2>✨ Novidades da versão ' + versaoAtual() + '</h2>' +
      '<ul style="list-style:none;margin:0 0 1.25rem 0;padding:0">' + lista + '</ul>' +
      '<label style="display:flex;align-items:center;gap:.5rem;font-size:.85rem;color:var(--muted);cursor:pointer;margin-bottom:1.5rem">' +
        '<input type="checkbox" id="chkNovidades" style="width:15px;height:15px;accent-color:var(--accent);cursor:pointer"/>' +
        'Não mostrar novamente até uma nova versão ser instalada' +
      '</label>' +
      '<div style="display:flex;gap:.75rem;justify-content:flex-end">' +
        '<button class="btn btn-primary" id="btnNovidadesOk">Entendi</button>' +
      '</div>';

    overlay.appendChild(modal);

    function fechar() {
      var chk = document.getElementById('chkNovidades');
      if (chk && chk.checked) salvarNaoMostrar();
      overlay.remove();
    }

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) fechar();
    });
    modal.querySelector('#btnNovidadesOk').addEventListener('click', fechar);

    document.body.appendChild(overlay);
  }

  document.addEventListener('DOMContentLoaded', function () {
    // Preenche a versão na nav de todas as abas
    var vEl = document.getElementById('navVersion');
    if (vEl) vEl.textContent = 'v' + versaoAtual();

    // Uma vez por sessão (não em cada troca de aba)
    try {
      if (sessionStorage.getItem('novidadesMostrada') === versaoAtual()) return;
    } catch (e) { /* ignora */ }

    jaVistoNestaVersao().then(function (visto) {
      if (visto) return;
      try { sessionStorage.setItem('novidadesMostrada', versaoAtual()); } catch (e) { /* ignora */ }
      montarModal();
    });
  });
})();
