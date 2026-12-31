import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

const HTML_PATH = path.resolve('brasmanager_online.html');
const HTML_FILE = 'file://' + HTML_PATH;
const SCREENSHOTS_DIR = path.resolve('screenshots');

function getCodeContext(lineNumber, radius = 6) {
  if (!lineNumber || !fs.existsSync(HTML_PATH)) return '';
  const lines = fs.readFileSync(HTML_PATH, 'utf8').split(/\r?\n/);
  const start = Math.max(0, lineNumber - 1 - radius);
  const end = Math.min(lines.length, lineNumber + radius);
  const snippet = [];
  for (let i = start; i < end; i++) {
    const marker = i + 1 === lineNumber ? '>>>' : '   ';
    snippet.push(`${marker} ${String(i + 1).padStart(4, ' ')} | ${lines[i]}`);
  }
  return snippet.join('\n');
}

function extractLineFromStack(stack = '') {
  const match = stack.match(/brasmanager_online\.html:(\d+):(\d+)/) || stack.match(/:(\d+):(\d+)/);
  if (!match) return { line: null, column: null };
  return { line: Number(match[1]), column: Number(match[2]) };
}

async function runQAAgent() {
  console.log('🤖 [Agente QA] Iniciando teste em modo celular...');
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

  const erros = [];

  page.on('pageerror', (err) => {
    const stack = err.stack || '';
    const { line, column } = extractLineFromStack(stack);
    const context = getCodeContext(line);
    erros.push({
      tipo: 'Erro de execução (pageerror)',
      mensagem: err.message,
      linha: line,
      coluna: column,
      stack,
      contexto: context,
    });
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const loc = msg.location() || {};
      const line = loc.lineNumber ? loc.lineNumber + 1 : null;
      const column = loc.columnNumber ? loc.columnNumber + 1 : null;
      const context = getCodeContext(line);
      erros.push({
        tipo: 'Erro no console (console.error)',
        mensagem: msg.text(),
        linha: line,
        coluna: column,
        stack: loc.url ? `${loc.url}:${line || '?'}:${column || '?'}` : '',
        contexto: context,
      });
    }
  });

  try {
    await page.goto(HTML_FILE, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '01-inicio-celular.png'),
      fullPage: true,
    });

    const pageCheck = await page.evaluate(() => {
      const bodyText = (document.body?.innerText || '').trim();
      const childCount = document.body?.children?.length || 0;
      return {
        vazio: bodyText.length < 20 || childCount === 0,
        tamanhoTexto: bodyText.length,
        elementos: childCount,
      };
    });

    if (pageCheck.vazio) {
      erros.push({
        tipo: 'Tela preta / página vazia',
        mensagem: `TELA PRETA DETECTADA: o corpo da página carregou vazio (texto=${pageCheck.tamanhoTexto} chars, elementos=${pageCheck.elementos})!`,
        linha: null,
        coluna: null,
        stack: '',
        contexto: '',
      });
    }

    if (erros.length > 0) {
      const relatorio = erros.map((e, idx) => {
        const partes = [
          `[Erro #${idx + 1}] ${e.tipo}: ${e.mensagem}`,
          e.linha ? `Localização exata: brasmanager_online.html linha ${e.linha}, coluna ${e.coluna || '?'}` : '',
          e.stack ? `Stack trace:\n${e.stack}` : '',
          e.contexto ? `Trecho do código ao redor da linha ${e.linha}:\n${e.contexto}` : '',
        ].filter(Boolean);
        return partes.join('\n');
      }).join('\n\n----------------------------------------\n\n');

      const logFinal = [
        `[Agente QA - qa_browser.mjs] FALHA: ${erros.length} erro(s) detectado(s).`,
        `Corrija EXATAMENTE as linhas apontadas abaixo (proteja acessos a propriedades de objetos indefinidos e verifique a inicialização do estado/clubes):`,
        '',
        relatorio,
      ].join('\n');

      fs.writeFileSync('qa-error.log', logFinal, 'utf8');

      console.error('❌ [Agente QA] FALHA: Erros detectados:');
      for (const e of erros) {
        const locTxt = e.linha ? ` (linha ${e.linha}:${e.coluna || '?'})` : '';
        console.error(`- ${e.tipo}: ${e.mensagem}${locTxt}`);
        if (e.stack) console.error(e.stack);
      }
      process.exitCode = 1;
      return;
    }

    console.log('🎉 [Agente QA] Testes visuais concluídos!');
  } catch (err) {
    const stack = err.stack || err.message;
    fs.writeFileSync(
      'qa-error.log',
      `[Agente QA - qa_browser.mjs] FALHA INESPERADA:\n${stack}`,
      'utf8'
    );
    console.error('❌ [Agente QA] FALHA:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

runQAAgent();
