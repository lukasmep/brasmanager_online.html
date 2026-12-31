import fs from 'fs';

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error('❌ GEMINI_API_KEY não configurada nos Secrets do repositório.');
  process.exit(1);
}

const errorLog = fs.existsSync('qa-error.log')
  ? fs.readFileSync('qa-error.log', 'utf8')
  : 'Falha desconhecida no agente de QA (sem qa-error.log).';

const htmlCode = fs.readFileSync('brasmanager_online.html', 'utf8');

const prompt = `
Você é um agente especialista em depurar aplicações HTML/JS/CSS single-file mobile.
O teste automatizado Playwright falhou no arquivo brasmanager_online.html com o seguinte erro:

--- ERRO ---
${errorLog}
--- FIM DO ERRO ---

Corrija o bug mantendo TODAS as funcionalidades, os 40 clubes da Série A e B de 2026, ordenação por posição, pé dominante (D/E), campo tático, intervalo e tela pós-rodada.
Retorne EXCLUSIVAMENTE o conteúdo HTML completo corrigido (começando em <!DOCTYPE html> e terminando em </html>), sem explicações e sem blocos markdown \`\`\`.

--- ARQUIVO ATUAL ---
${htmlCode}
`;

async function runAutoFixer() {
  console.log('🛠️ [Agente Corretor] Enviando erro para análise do Gemini...');
  const model = 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2 },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro na API Gemini (${res.status}): ${errText}`);
  }

  const data = await res.json();
  let fixedHtml = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  fixedHtml = fixedHtml.replace(/^```html\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();

  if (!fixedHtml.includes('<!DOCTYPE html>') || !fixedHtml.includes('</html>')) {
    throw new Error('A resposta da IA não retornou um HTML completo válido. Nenhuma alteração foi salva.');
  }

  fs.writeFileSync('brasmanager_online.html', fixedHtml, 'utf8');
  console.log('✅ [Agente Corretor] Correção aplicada em brasmanager_online.html!');
}

runAutoFixer().catch((err) => {
  console.error('❌ [Agente Corretor] FALHA:', err.message);
  process.exit(1);
});
