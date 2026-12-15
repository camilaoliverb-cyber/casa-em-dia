// Fase 1 da skill designer-web: varredura das telas.
const { CFG, VARIANTES, abrir, irPara, analisarNaPagina, nomeArquivo, garantir, chromium, path, fs } = require('./comum.cjs');

(async () => {
  const dir = garantir(path.join(CFG.saida, 'auditoria'));
  const browser = await chromium.launch();
  const resultado = { base: CFG.base, data: new Date().toISOString(), telas: {} };
  for (const v of VARIANTES) {
    const { ctx, page, erros } = await abrir(browser, v);
    for (const rota of CFG.rotas) {
      erros.length = 0;
      await irPara(page, rota);
      const arq = `${nomeArquivo(rota)}-${v.id}.png`;
      await page.screenshot({ path: path.join(dir, arq), fullPage: true });
      const a = await page.evaluate(analisarNaPagina);
      // links internos quebrados
      const links = await page.$$eval('a[href^="/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
      const quebrados = [];
      for (const href of links) {
        const r = await page.request.get(CFG.base + href).catch(() => null);
        if (!r || r.status() >= 400) quebrados.push({ href, status: r?.status() ?? 'sem resposta' });
      }
      resultado.telas[rota] = resultado.telas[rota] || {};
      resultado.telas[rota][v.id] = { screenshot: arq, ...a, linksQuebrados: quebrados, erros: [...erros], rolagemLateral: a.largura > a.telaLargura };
      console.log(`${v.id} ${rota}: alvos pequenos ${a.alvosPequenos.length}, contraste baixo ${a.contraste.length}, fontes < 14px ${a.fontesPequenas.length}, links quebrados ${quebrados.length}, erros ${erros.length}`);
    }
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(dir, 'auditoria.json'), JSON.stringify(resultado, null, 2));
  console.log('Pronto:', path.join(dir, 'auditoria.json'));
})().catch((e) => { console.error(e); process.exit(1); });
