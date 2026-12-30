import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

const HTML_FILE = 'file://' + path.resolve('brasmanager_online.html');
const SCREENSHOT_DIR = path.resolve('screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function runQAAgent() {
  console.log('🤖 [Agente QA] Iniciando teste em modo celular...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });

  const page = await context.newPage();
  const erros = [];

  page.on('pageerror', (err) => erros.push(`Erro de execução: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') erros.push(`Erro no console: ${msg.text()}`);
  });

  try {
    await page.goto(HTML_FILE, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    const textoTela = await page.evaluate(() => document.body.innerText.trim());
    if (textoTela.length < 20) {
      throw new Error('TELA PRETA DETECTADA: o corpo da página carregou vazio!');
    }
    await page.screenshot({ path: `${SCREENSHOT_DIR}/01-inicio.png` });

    const abas = ['Elenco', 'Partida', 'Mercado', 'Tabela', 'Clube'];
    for (const aba of abas) {
      const btnAba = page.locator(`button:has-text("${aba}")`).last();
      if (await btnAba.isVisible()) {
        await btnAba.click();
        await page.waitForTimeout(300);
      }
    }
    await page.screenshot({ path: `${SCREENSHOT_DIR}/02-abas-ok.png` });

    if (erros.length > 0) {
      throw new Error(`Erros detectados:\n- ${erros.join('\n- ')}`);
    }
    console.log('🎉 [Agente QA] Testes visuais concluídos!');
  } catch (err) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/ERRO-CRITICO.png` });
    console.error('❌ [Agente QA] FALHA:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

runQAAgent();
