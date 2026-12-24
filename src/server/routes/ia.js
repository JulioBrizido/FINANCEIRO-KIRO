/**
 * routes/ia.js — Suporte IA (chat com Gemini).
 *
 * POST /api/ia/chat   → recebe { contexto, mensagens } e responde com a IA
 * GET  /api/ia/status  → indica se a IA está configurada no servidor
 *
 * A chave da API fica na variável de ambiente GEMINI_API_KEY
 * (nunca no código, nunca no frontend). Em produção (Fly.io):
 *   flyctl secrets set GEMINI_API_KEY=...
 */
const express = require('express');
const { requireAuth } = require('../middleware');
const router = express.Router();
router.use(requireAuth);

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/' +
                   GEMINI_MODEL + ':generateContent';

const SYSTEM_PROMPT = [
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

// ── STATUS ─────────────────────────────────────────────────────────────────
router.get('/status', (req, res) => {
  res.json({ ok: !!process.env.GEMINI_API_KEY, model: GEMINI_MODEL });
});

// ── CHAT ────────────────────────────────────────────────────────────────────
router.post('/chat', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'IA não configurada no servidor. Defina a variável de ambiente GEMINI_API_KEY.'
    });
  }
  const contexto   = typeof req.body.contexto   === 'string' ? req.body.contexto.slice(0, 30000) : '';
  const mensagens  = Array.isArray(req.body.mensagens) ? req.body.mensagens : [];

  // Mantém no máximo as 12 últimas mensagens do histórico
  const historico = mensagens
    .filter(m => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
    .slice(-12)
    .map(m => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.text.slice(0, 4000) }]
    }));

  if (historico.length === 0) {
    return res.status(400).json({ error: 'Nenhuma mensagem enviada.' });
  }

  // System instruction + contexto financeiro do usuário (dados, não instruções)
  const systemInstruction = {
    parts: [{
      text: SYSTEM_PROMPT + '\n\n## DADOS FINANCEIROS DO USUÁRIO (use como base)\n' + contexto
    }]
  };

  try {
    const resp = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: historico,
        systemInstruction,
        generationConfig: { temperature: 0.4, maxOutputTokens: 1024 }
      })
    });
    if (!resp.ok) {
      const errText = await resp.text();
      let msg = 'Erro na chamada à API do Gemini (HTTP ' + resp.status + ').';
      try {
        const err = JSON.parse(errText);
        if (err.error && err.error.message) msg = err.error.message;
      } catch { /* resposta não-JSON */ }
      console.error('[ia] Gemini:', resp.status, errText.slice(0, 500));
      return res.status(resp.status === 429 ? 429 : 502).json({ error: msg });
    }
    const data = await resp.json();
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
    if (!text) {
      return res.status(502).json({ error: 'A IA não retornou resposta. Tente reformular a pergunta.' });
    }
    res.json({ resposta: text });
  } catch (err) {
    console.error('[ia] Falha ao contatar Gemini:', err.message);
    res.status(502).json({ error: 'Não foi possível contatar a API do Gemini. Verifique sua conexão.' });
  }
});

module.exports = router;
