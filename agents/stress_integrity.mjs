import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

const HTML_FILE = 'file://' + path.resolve('brasmanager_online.html');

async function runIntegrityAgent() {
  console.log('🔍 [Agente Auditor] Validando integridade...');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

  try {
    await page.goto(HTML_FILE, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);

    const relatorio = await page.evaluate(() => {
      const chaves = Object.keys(localStorage).filter((k) => k.includes('brasmanager'));
      if (chaves.length === 0) return { erro: 'Nenhum save encontrado no localStorage.' };

      const raw = localStorage.getItem(chaves[0]);
      if (raw.includes('NaN')) return { erro: 'Valor NaN detectado!' };

      const state = JSON.parse(raw);
      const clubes = Object.values(state.clubs || {});
      let totalJogadores = 0;
      let semPeDominante = 0;
      let forcaInvalida = 0;

      for (const c of clubes) {
        const elenco = c.players || [];
        totalJogadores += elenco.length;
        for (const p of elenco) {
          if (!p.ovr || p.ovr < 1 || p.ovr > 99) forcaInvalida++;
          if (!p.foot) semPeDominante++;
        }
      }

      const scrollOk = Array.from(document.querySelectorAll('*')).some((el) => {
        const style = window.getComputedStyle(el);
        return (style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight >= el.clientHeight;
      });

      return { totalClubes: clubes.length, totalJogadores, forcaInvalida, semPeDominante, scrollOk };
    });

    if (relatorio.erro) throw new Error(relatorio.erro);
    console.table(relatorio);

    if (relatorio.totalClubes < 40) throw new Error(`Esperado 40 clubes, veio ${relatorio.totalClubes}.`);
    if (relatorio.forcaInvalida > 0) throw new Error(`Força inválida em ${relatorio.forcaInvalida} atletas.`);
    if (!relatorio.scrollOk) throw new Error('Container de rolagem vertical não encontrado.');

    console.log('🎉 [Agente Auditor] Integridade OK!');
  } catch (err) {
    const detalhes = [
      `[Agente Auditor - stress_integrity.mjs] FALHA: ${err.message}`,
      `Requisitos obrigatórios ao carregar brasmanager_online.html:`,
      `1. Salvar automaticamente no localStorage logo no carregamento (DOMContentLoaded) uma chave contendo "brasmanager" (ex: "brasmanager_save_v1").`,
      `2. O JSON salvo não pode conter "NaN" e deve ter a estrutura { clubs: { ... } } com 40 clubes (20 Série A + 20 Série B).`,
      `3. Cada clube em state.clubs deve ter array "players" onde cada jogador possui "ovr" numérico entre 1 e 99 e "foot" preenchido ("D" ou "E").`,
      `4. Deve existir ao menos um container na página com overflow-y: auto ou scroll.`
    ].join('\n');

    fs.writeFileSync('qa-error.log', detalhes, 'utf8');
    console.error('❌ [Agente Auditor] FALHA:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

runIntegrityAgent();
