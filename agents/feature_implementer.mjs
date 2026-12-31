import fs from 'fs';

const API_KEY = process.env.GEMINI_API_KEY;
const FEATURE_REQUEST = (process.env.FEATURE_REQUEST || '').trim();
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const TARGET_FILE = 'brasmanager_online.html';

if (!API_KEY) {
  console.error('❌ GEMINI_API_KEY não configurada.');
  process.exit(1);
}

if (!FEATURE_REQUEST) {
  console.error('❌ Nenhum pedido de implementação informado em FEATURE_REQUEST.');
  process.exit(1);
}

const originalCode = fs.readFileSync(TARGET_FILE, 'utf8');
const errorLog = fs.existsSync('qa-error.log') ? fs.readFileSync('qa-error.log', 'utf8') : '';

const prompt = `
Você é um engenheiro de software sênior fazendo uma EDIÇÃO CIRÚRGICA no arquivo "${TARGET_FILE}".

PEDIDO DO USUÁRIO:
${FEATURE_REQUEST}

${errorLog ? `ERRO NA TENTATIVA ANTERIOR (corrija mantendo o pedido acima):\n${errorLog}\n` : ''}

REGRAS OBRIGATÓRIAS:
1. NÃO reescreva o arquivo inteiro.
2. NÃO remova, simplifique ou altere funcionalidades existentes do jogo que não tenham relação direta com o pedido.
3. Retorne EXCLUSIVAMENTE um JSON válido (sem markdown, sem explicações fora do JSON) no formato:
{
  "patches": [
    {
      "search": "trecho EXATO existente no arquivo atual (com contexto suficiente para ser único)",
      "replace": "novo trecho substituindo o search"
    }
  ]
}
4. Cada bloco "search" DEVE existir literalmente (caractere por caractere) no código atual abaixo.
5. Mantenha o código limpo, sem erros de JavaScript e compatível com mobile (390x844).

CÓDIGO ATUAL DE ${TARGET_FILE}:
${originalCode}
`;

async function run() {
  console.log(`🤖 [Agente Implementador] Solicitando patch cirúrgico ao modelo ${MODEL}...`);

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro na API Gemini (${res.status}): ${errText}`);
  }

  const data = await res.json();
  let rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  rawText = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();

  const parsed = JSON.parse(rawText);
  const patches = parsed?.patches;

  if (!Array.isArray(patches) || patches.length === 0) {
    throw new Error('A IA não retornou nenhum patch válido.');
  }

  let updatedCode = originalCode;

  for (let idx = 0; idx < patches.length; idx++) {
    const { search, replace } = patches[idx];
    if (typeof search !== 'string' || typeof replace !== 'string' || search.length === 0) {
      throw new Error(`Patch #${idx + 1} inválido (search/replace vazio).`);
    }
    if (!updatedCode.includes(search)) {
      throw new Error(`Patch #${idx + 1} rejeitado: trecho "search" não encontrado exatamente no arquivo.`);
    }
    updatedCode = updatedCode.replace(search, replace);
    console.log(`✅ Patch #${idx + 1} aplicado com sucesso.`);
  }

  // Travas de segurança anti-apagamento
  if (updatedCode.length < originalCode.length * 0.95) {
    throw new Error(
      `TRAVA ANTI-APAGAMENTO ATIVADA: o arquivo encolheu demais (antes=${originalCode.length}, depois=${updatedCode.length}). Alteração abortada.`
    );
  }

  if (!updatedCode.includes('</body>') || !updatedCode.includes('</html>')) {
    throw new Error('TRAVA DE INTEGRIDADE: tags </body> ou </html> ausentes após o patch.');
  }

  fs.writeFileSync(TARGET_FILE, updatedCode, 'utf8');
  console.log(`🎉 [Agente Implementador] ${patches.length} patch(es) cirúrgico(s) aplicados em ${TARGET_FILE}.`);
}

run().catch((err) => {
  console.error('❌ [Agente Implementador] FALHA:', err.message);
  process.exit(1);
});
