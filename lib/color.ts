// Diz se uma cor de fundo é clara: aí o texto por cima deve ser escuro (melhor contraste).
function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isLight(hex: string | null | undefined): boolean {
  if (!hex || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return false;
  const L = luminance(hex);
  const comBranco = 1.05 / (L + 0.05);
  const comEscuro = (L + 0.05) / (luminance('#111827') + 0.05);
  return comEscuro > comBranco;
}
