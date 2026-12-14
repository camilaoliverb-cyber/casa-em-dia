// Datas sempre como texto ISO "AAAA-MM-DD" (sem fuso), para não haver erros de um dia.

export function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function daysInMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1-12
}

/** Monta data ISO; mês pode "estourar" (13 = janeiro do ano seguinte); dia é limitado ao fim do mês. */
export function makeDate(y: number, m: number, d: number) {
  const total = y * 12 + (m - 1);
  const yy = Math.floor(total / 12);
  const mm = (total % 12) + 1;
  const dd = Math.min(d, daysInMonth(yy, mm));
  return `${yy}-${pad(mm)}-${pad(dd)}`;
}

export function parse(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return { y, m, d };
}

export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(iso: string, n: number) {
  const { y, m, d } = parse(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function addMonths(iso: string, n: number) {
  const { y, m, d } = parse(iso);
  return makeDate(y, m + n, d);
}

/** Diferença em dias (b - a) */
export function diffDays(a: string, b: string) {
  const pa = parse(a);
  const pb = parse(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
}

export function monthKey(iso: string) {
  return iso.slice(0, 7); // "AAAA-MM"
}

export function monthStart(key: string) {
  return `${key}-01`;
}

export function monthEnd(key: string) {
  const { y, m } = parse(`${key}-01`);
  return makeDate(y, m, 31);
}

export function shiftMonth(key: string, n: number) {
  return monthKey(addMonths(`${key}-01`, n));
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function monthName(key: string) {
  const { y, m } = parse(`${key}-01`);
  const nome = MESES[m - 1];
  return `${nome[0].toUpperCase()}${nome.slice(1)} de ${y}`;
}

export function monthShort(key: string) {
  const { y, m } = parse(`${key}-01`);
  return `${MESES_CURTOS[m - 1]}/${String(y).slice(2)}`;
}

/** dd/mm/aaaa */
export function fmtDate(iso: string | null | undefined) {
  if (!iso) return '';
  const { y, m, d } = parse(iso);
  return `${pad(d)}/${pad(m)}/${y}`;
}

/** dd/mm */
export function fmtDay(iso: string) {
  const { m, d } = parse(iso);
  return `${pad(d)}/${pad(m)}`;
}

/** Texto amigável: "hoje", "amanhã", "em 5 dias", "venceu há 2 dias" */
export function relativeDays(days: number) {
  if (days === 0) return 'vence hoje';
  if (days === 1) return 'vence amanhã';
  if (days > 1) return `faltam ${days} dias`;
  if (days === -1) return 'venceu ontem';
  return `venceu há ${-days} dias`;
}
