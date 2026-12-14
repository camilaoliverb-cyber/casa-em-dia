const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function brl(v: number | string | null | undefined) {
  return fmt.format(Number(v ?? 0)).replace(/ /g, ' ');
}

/** Converte "1.234,56", "1234,5", "1234.56" ou "R$ 12" em número. Retorna NaN se inválido. */
export function parseMoney(text: string): number {
  let s = String(text).replace(/[R$\s]/g, '');
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastComma > lastDot) {
    s = s.replace(/\./g, '').replace(',', '.'); // formato brasileiro
  } else if (lastDot > -1 && lastComma > -1) {
    s = s.replace(/,/g, ''); // 1,234.56
  } else if (lastDot > -1 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ''); // 1.234 = mil duzentos e trinta e quatro
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

/** Formata número para campo de edição: 1234.5 -> "1.234,50" */
export function moneyInput(v: number | null | undefined) {
  if (v == null || Number.isNaN(v)) return '';
  return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function sum(values: Array<number | string>) {
  return Math.round(values.reduce<number>((a, b) => a + Number(b), 0) * 100) / 100;
}
