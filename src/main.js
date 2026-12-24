const { app, BrowserWindow, Menu, ipcMain } = require('electron')
const path = require('path')
const fs   = require('fs')

// Mantém referência global para evitar garbage collection
let mainWindow

// ── PERSISTÊNCIA DA CHAVE GEMINI (arquivo local, fora do código) ───────────
const KEY_FILE = path.join(app.getPath('userData'), 'gemini_key.txt')

function lerChaveGemini() {
  try { return fs.readFileSync(KEY_FILE, 'utf8').trim(); } catch { return ''; }
}
function salvarChaveGemini(key) {
  fs.writeFileSync(KEY_FILE, key.trim(), 'utf8');
}

// ── IPC: SUPORTE IA ────────────────────────────────────────────────────────
ipcMain.handle('ia:getKey', () => lerChaveGemini());
ipcMain.handle('ia:setKey', (_e, key) => { salvarChaveGemini(key); return true; });

ipcMain.handle('ia:chamar', async (_e, { apiKey, mensagens, contexto }) => {
  const key = apiKey || lerChaveGemini();
  if (!key) return { erro: 'Chave da API não configurada.' };

  const SYSTEM_PROMPT = [
    'Você é o "Suporte IA" do Financeiro Fácil, um sistema de controle financeiro pessoal.',
    'Responda SEMPRE em português do Brasil, de forma clara, objetiva e amigável.',
    'Baseie suas respostas EXCLUSIVAMENTE nos dados financeiros fornecidos no contexto.',
    'Se um dado necessário não estiver no contexto, diga que não tem essa informação.',
    'Use valores em R$ formatados (ex: R$ 1.234,56).',
    'Quando fizer sentido, cite números específicos dos dados.',
    'Evite respostas longas demais: prefira listas curtas e diretas.',
    'Você pode dar sugestões práticas de organização e economia, mas não é consultor',
    'de investimentos — evite recomendar ativos específicos.',
    'As respostas podem usar Markdown simples (negrito e listas).'
  ].join('\n');

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: mensagens.map(m => ({ role: m.role, parts: [{ text: m.text }] })),
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT + '\n\n## DADOS FINANCEIROS DO USUÁRIO\n' + contexto }]
        },
        generationConfig: { temperature: 0.4, maxOutputTokens: 1024 }
      })
    });
    const data = await resp.json();
    if (!resp.ok) {
      const msg = (data.error && data.error.message) || ('HTTP ' + resp.status);
      return { erro: msg };
    }
    const text = (data.candidates || [])
      .map(c => (c.content && c.content.parts || []).map(p => p.text || '').join(''))
      .join('');
    return text ? { resposta: text } : { erro: 'A IA não retornou resposta. Tente reformular a pergunta.' };
  } catch (err) {
    return { erro: 'Falha ao contatar o Gemini: ' + err.message };
  }
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'Financeiro Fácil',
    // Remove a barra de título nativa do sistema operacional
    frame: true,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      // Permite IndexedDB e localStorage funcionar normalmente
      webSecurity: true
    }
  })

  // Remove o menu superior (File, Edit, View…)
  Menu.setApplicationMenu(null)

  // Abre o app em tela cheia
  mainWindow.maximize()

  // Carrega o index.html local
  mainWindow.loadFile(path.join(__dirname, 'html', 'index.html'))

  // DevTools desativadas no executável (produção)
  if (!app.isPackaged) {
    // Somente em desenvolvimento (electron .)
    // mainWindow.webContents.openDevTools()
  }

  // Bloqueia atalhos que abrem DevTools (F12, Ctrl+Shift+I, Ctrl+R, etc.)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    const key = input.key.toLowerCase()
    if (input.type === 'keyDown' && (
      key === 'f12' ||
      (input.control && input.shift && key === 'i') ||
      (input.control && input.shift && key === 'j') ||
      (input.control && key === 'r')
    )) {
      event.preventDefault()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  createWindow()

  // No macOS é comum recriar a janela ao clicar no ícone do dock
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Encerra o app quando todas as janelas são fechadas (Windows e Linux)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
