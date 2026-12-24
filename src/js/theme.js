/**
 * theme.js — alterna entre tema claro e escuro.
 *
 * O tema é aplicado via data-theme no <html> e salvo em localStorage
 * ('ff_tema'), então persiste entre sessões tanto no Electron quanto no
 * navegador. Páginas podem reagir à troca registrando window.onThemeChange.
 */

(function () {
  function icone(tema) {
    // Sol quando está escuro (clique → claro); lua quando está claro (clique → escuro)
    return tema === 'light' ? '🌙' : '☀️';
  }

  function aplicar(tema) {
    document.documentElement.dataset.theme = tema;
    try { localStorage.setItem('ff_tema', tema); } catch (e) { /* storage indisponível */ }
    const btn = document.getElementById('btnTema');
    if (btn) {
      btn.textContent = icone(tema);
      btn.title = tema === 'light' ? 'Mudar para tema escuro' : 'Mudar para tema claro';
    }
    if (typeof window.onThemeChange === 'function') window.onThemeChange(tema);
  }

  window.toggleTema = function () {
    const atual = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    aplicar(atual === 'light' ? 'dark' : 'light');
  };

  let salvo = 'dark';
  try { salvo = localStorage.getItem('ff_tema') || 'dark'; } catch (e) { /* ignora */ }
  aplicar(salvo === 'light' ? 'light' : 'dark');
})();
