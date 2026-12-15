// Fase 2 da skill designer-web: aplica cada modelo-N.css nas telas reais e monta a página de comparação.
const { CFG, VARIANTES, abrir, irPara, analisarNaPagina, nomeArquivo, garantir, chromium, path, fs } = require('./comum.cjs');

function info(css, i) {
  const m = css.match(/\/\*([\s\S]*?)\*\//);
  const txt = m ? m[1] : '';
  const campo = (k) => (txt.match(new RegExp(`${k}\\s*:\\s*(.+)`, 'i')) || [])[1]?.trim() ?? '';
  return { nome: campo('Nome') || `Modelo ${i}`, ideia: campo('Ideia'), paleta: campo('Paleta'), fonte: campo('Fonte') };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

(async () => {
  const dir = garantir(path.join(CFG.saida, 'propostas'));
  const imgDir = garantir(path.join(dir, 'imagens'));
  const modelos = fs.readdirSync(dir).filter((f) => /^modelo-\d+\.css$/.test(f)).sort();
  if (!modelos.length) throw new Error(`Nenhum modelo-N.css em ${dir}`);
  const colunas = [{ id: 'atual', css: '', nome: 'Atual', ideia: 'Como o app está hoje' }].concat(
    modelos.map((f, i) => {
      const css = fs.readFileSync(path.join(dir, f), 'utf8');
      return { id: f.replace('.css', ''), css, ...info(css, i + 1) };
    }),
  );

  const browser = await chromium.launch();
  const contraste = {};
  for (const col of colunas) {
    contraste[col.id] = 0;
    for (const v of VARIANTES) {
      const { ctx, page } = await abrir(browser, v, col.css);
      for (const rota of CFG.rotas) {
        await irPara(page, rota);
        await page.screenshot({ path: path.join(imgDir, `${col.id}-${nomeArquivo(rota)}-${v.id}.png`) });
        const a = await page.evaluate(analisarNaPagina);
        contraste[col.id] += a.contraste.length;
        if (col.id !== 'atual' && a.contraste.length) {
          console.log(`  ${col.id} ${v.id} ${rota}: contraste baixo →`, a.contraste.slice(0, 5).map((c) => `"${c.texto}" ${c.contraste}`).join(' | '));
        }
      }
      await ctx.close();
    }
    console.log(`${col.nome}: ${contraste[col.id]} textos com contraste abaixo do mínimo`);
  }
  await browser.close();

  const linhas = (variante) =>
    CFG.rotas
      .map(
        (rota) => `<tr><th>${esc(rota === '/' ? 'Início' : rota.slice(1))}</th>${colunas
          .map((c) => `<td><img loading="lazy" src="imagens/${c.id}-${nomeArquivo(rota)}-${variante}.png" alt="${esc(c.nome)} - ${esc(rota)}"></td>`)
          .join('')}</tr>`,
      )
      .join('\n');

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Propostas de design</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;margin:0;background:#f4f5f7;color:#15181d}
header{padding:24px 20px 8px}h1{margin:0 0 4px;font-size:1.6rem}p{margin:0 0 8px;color:#5b6270}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;padding:8px 20px 16px}
.c{background:#fff;border:1px solid #dde1e7;border-radius:14px;padding:14px}.c h2{margin:0 0 6px;font-size:1.1rem}.c small{color:#5b6270;display:block;margin-top:6px}
.ok{color:#15803d;font-weight:700}.warn{color:#b91c1c;font-weight:700}
nav{display:flex;gap:8px;padding:0 20px 12px}nav button{font:inherit;padding:10px 16px;border-radius:10px;border:1px solid #dde1e7;background:#fff;cursor:pointer;font-weight:700}
nav button[aria-pressed=true]{background:#15181d;color:#fff}
.wrap{overflow-x:auto;padding:0 20px 40px}table{border-collapse:separate;border-spacing:12px 16px}
th{position:sticky;left:0;background:#f4f5f7;text-align:left;vertical-align:top;font-size:.9rem;padding-top:4px;min-width:90px}
thead th{position:static;font-size:1rem}td img{width:260px;border-radius:18px;border:1px solid #dde1e7;display:block;box-shadow:0 2px 10px rgba(0,0,0,.08)}
.hide{display:none}
</style></head><body>
<header><h1>Propostas de design</h1><p>Mesmas telas, mesmos dados. Só muda o visual. Role para o lado para comparar; escolha um modelo (ou peça uma mistura).</p></header>
<section class="cards">${colunas
    .map(
      (c) => `<div class="c"><h2>${esc(c.nome)}</h2><div>${esc(c.ideia)}</div>${c.paleta ? `<small>Paleta: ${esc(c.paleta)}</small>` : ''}${c.fonte ? `<small>Fonte: ${esc(c.fonte)}</small>` : ''}<small class="${contraste[c.id] ? 'warn' : 'ok'}">${contraste[c.id] ? `${contraste[c.id]} textos com pouco contraste` : 'Leitura OK (contraste AA em todas as telas)'}</small></div>`,
    )
    .join('')}</section>
<nav><button aria-pressed="true" data-v="${VARIANTES[0].id}">Modo claro (Android)</button><button aria-pressed="false" data-v="${VARIANTES[1].id}">Modo escuro (iPhone)</button></nav>
${VARIANTES.map(
  (v, i) => `<div class="wrap ${i ? 'hide' : ''}" id="${v.id}"><table><thead><tr><th></th>${colunas.map((c) => `<th>${esc(c.nome)}</th>`).join('')}</tr></thead><tbody>${linhas(v.id)}</tbody></table></div>`,
).join('\n')}
<script>document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{document.querySelectorAll('nav button').forEach(x=>x.setAttribute('aria-pressed',x===b));document.querySelectorAll('.wrap').forEach(w=>w.classList.toggle('hide',w.id!==b.dataset.v))})</script>
</body></html>`;
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  fs.writeFileSync(path.join(dir, 'resumo.json'), JSON.stringify({ colunas: colunas.map(({ css, ...c }) => c), contraste }, null, 2));
  console.log('Pronto:', path.join(dir, 'index.html'));
})().catch((e) => { console.error(e); process.exit(1); });
