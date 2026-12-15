// Funções compartilhadas da skill designer-web (login, navegação e análise da tela).
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const CFG = {
  base: process.env.BASE || 'http://localhost:3000',
  rotas: (process.env.ROTAS || '/').split(',').map((s) => s.trim()).filter(Boolean),
  loginUrl: process.env.LOGIN_URL || '',
  email: process.env.LOGIN_EMAIL || '',
  senha: process.env.LOGIN_SENHA || '',
  saida: process.env.SAIDA || 'design',
};

const VARIANTES = [
  { id: 'android-claro', device: devices['Pixel 7'], colorScheme: 'light' },
  { id: 'iphone-escuro', device: devices['iPhone 14'], colorScheme: 'dark' },
];

async function abrir(browser, variante, cssExtra) {
  const ctx = await browser.newContext({ ...variante.device, locale: 'pt-BR', colorScheme: variante.colorScheme, deviceScaleFactor: 2 });
  if (cssExtra) {
    await ctx.addInitScript((css) => {
      const add = () => {
        if (document.getElementById('__proposta')) return;
        const s = document.createElement('style');
        s.id = '__proposta';
        s.textContent = css;
        (document.head || document.documentElement).appendChild(s);
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add);
      else add();
    }, cssExtra);
  }
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  if (CFG.loginUrl && CFG.email) {
    await page.goto(CFG.base + CFG.loginUrl);
    await page.getByLabel(/e-?mail/i).first().fill(CFG.email);
    await page.getByLabel(/senha/i).first().fill(CFG.senha);
    await page.getByRole('button', { name: /^entrar$/i }).last().click();
    await page.waitForURL((u) => !u.pathname.startsWith(CFG.loginUrl), { timeout: 20000 });
  }
  return { ctx, page, erros };
}

async function irPara(page, rota) {
  await page.goto(CFG.base + rota, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(800);
}

/** Roda dentro da página: mede botões, contraste, fontes e cores usadas. */
function analisarNaPagina() {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const fundo = (el) => {
    let layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    let base = { r: 255, g: 255, b: 255 };
    if (!layers.length || layers[layers.length - 1].a < 1) {
      base = document.documentElement.dataset.theme === 'dark' ? { r: 14, g: 17, b: 22 } : base;
    }
    for (const l of layers.reverse()) base = { r: l.r * l.a + base.r * (1 - l.a), g: l.g * l.a + base.g * (1 - l.a), b: l.b * l.a + base.b * (1 - l.a) };
    return base;
  };
  const visivel = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'; };
  const nome = (el) => (el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const sel = (el) => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');

  const alvosPequenos = [];
  const semNome = [];
  for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], summary')) {
    if (!visivel(el)) continue;
    const r = el.getBoundingClientRect();
    const alvo = el.closest('label') && el.tagName === 'INPUT' ? el.closest('label').getBoundingClientRect() : r;
    if (alvo.width < 44 || alvo.height < 44) alvosPequenos.push({ el: sel(el), nome: nome(el), w: Math.round(alvo.width), h: Math.round(alvo.height) });
    if (!nome(el) && !el.labels?.length) semNome.push({ el: sel(el) });
  }

  const contraste = [];
  const fontesPequenas = [];
  const cores = {};
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const vistos = new Set();
  while (walker.nextNode()) {
    const t = walker.currentNode;
    const el = t.parentElement;
    if (!el || vistos.has(el) || !t.textContent.trim() || !visivel(el) || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    vistos.add(el);
    const s = getComputedStyle(el);
    const fg = parse(s.color);
    if (!fg) continue;
    const bg = fundo(el);
    const size = parseFloat(s.fontSize);
    const bold = Number(s.fontWeight) >= 700;
    const grande = size >= 24 || (bold && size >= 18.66);
    const r = ratio(fg, bg);
    const minimo = grande ? 3 : 4.5;
    const texto = t.textContent.trim().slice(0, 40);
    if (r < minimo) contraste.push({ texto, el: sel(el), contraste: Math.round(r * 100) / 100, minimo, cor: s.color, fundo: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})` });
    if (size < 14) fontesPequenas.push({ texto, el: sel(el), px: size });
    cores[s.color] = (cores[s.color] || 0) + 1;
  }
  for (const el of document.querySelectorAll('*')) {
    if (!visivel(el)) continue;
    const c = getComputedStyle(el).backgroundColor;
    if (parse(c)?.a > 0) cores['fundo ' + c] = (cores['fundo ' + c] || 0) + 1;
  }
  const paleta = Object.entries(cores).sort((a, b) => b[1] - a[1]).slice(0, 20);
  const fonte = getComputedStyle(document.body).fontFamily;
  return { alvosPequenos, semNome, contraste, fontesPequenas, paleta, fonte, largura: document.documentElement.scrollWidth, telaLargura: innerWidth };
}

function nomeArquivo(rota) {
  return rota === '/' ? 'inicio' : rota.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-');
}

function garantir(dir) { fs.mkdirSync(dir, { recursive: true }); return dir; }

module.exports = { CFG, VARIANTES, abrir, irPara, analisarNaPagina, nomeArquivo, garantir, chromium, path, fs };
