// Lê a planilha "controle_pagamentos_mensal.xlsx" (uma aba por mês) e converte em contas.
import { pad } from './dates';
import { parseMoney } from './money';

export type SheetInput = { sheet: string; data: unknown[][] };

export type ImportRow = {
  sheet: string;
  line: number;
  due_date: string; // AAAA-MM-DD
  description: string;
  category: string;
  amount: number;
  paid_at: string | null;
  paid: boolean;
};

export type ImportResult = { rows: ImportRow[]; problems: string[]; sheets: Array<{ name: string; count: number; month: string | null }> };

export function normalize(s: unknown) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

const MESES: Record<string, number> = {
  jan: 1, janeiro: 1, fev: 2, fevereiro: 2, mar: 3, marco: 3, abr: 4, abril: 4, mai: 5, maio: 5, jun: 6, junho: 6,
  jul: 7, julho: 7, ago: 8, agosto: 8, set: 9, setembro: 9, out: 10, outubro: 10, nov: 11, novembro: 11, dez: 12, dezembro: 12,
};

/** Tenta descobrir o mês/ano pelo nome da aba: "Janeiro 2026", "jan-26", "01/2026"... */
export function monthFromSheetName(name: string): string | null {
  const n = normalize(name);
  const year = n.match(/(20\d{2})/)?.[1] ?? (n.match(/\b(\d{2})\b(?!.*\d)/)?.[1] ? `20${n.match(/\b(\d{2})\b(?!.*\d)/)![1]}` : null);
  let month: number | undefined;
  for (const [k, v] of Object.entries(MESES)) if (new RegExp(`\\b${k}`).test(n)) { month = v; break; }
  if (!month) {
    const m = n.match(/\b(0?[1-9]|1[0-2])\s*[/\-.]\s*(20)?\d{2}\b/);
    if (m) month = Number(m[1]);
  }
  return month && year ? `${year}-${pad(month)}` : null;
}

/** Converte célula em data ISO. Aceita Date, número de série do Excel, "dd/mm/aaaa", "dd/mm" e só o dia. */
export function toISODate(v: unknown, fallbackMonth: string | null): string | null {
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v.getTime())) {
    return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  }
  if (typeof v === 'number') {
    if (v > 20000 && v < 80000) {
      const d = new Date(Math.round((v - 25569) * 86400000)); // série do Excel
      return toISODate(d, null);
    }
    if (v >= 1 && v <= 31 && fallbackMonth) return valid(`${fallbackMonth}-${pad(v)}`);
    return null;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (m) return valid(`${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(+m[2])}-${pad(+m[1])}`);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return valid(`${m[1]}-${m[2]}-${m[3]}`);
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})$/);
  if (m && fallbackMonth) return valid(`${fallbackMonth.slice(0, 4)}-${pad(+m[2])}-${pad(+m[1])}`);
  m = s.match(/^(?:dia\s*)?(\d{1,2})$/i);
  if (m && fallbackMonth) return valid(`${fallbackMonth}-${pad(+m[1])}`);
  return null;
}

function valid(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) {
    // dia 31 num mês de 30: usa o último dia
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `${y}-${pad(m)}-${pad(Math.min(d, last))}`;
  }
  return iso;
}

const COLS = {
  due: ['vencimento', 'venc', 'data de vencimento', 'data venc'],
  desc: ['o que sera pago', 'descricao', 'conta', 'o que', 'item'],
  cat: ['categoria'],
  value: ['valor (r$)', 'valor', 'valor r$'],
  paidAt: ['data do pagamento', 'data pagamento', 'pago em', 'data pgto'],
  status: ['status', 'situacao'],
};

function findCol(header: string[], names: string[]) {
  for (const n of names) {
    const i = header.findIndex((h) => h === n);
    if (i >= 0) return i;
  }
  for (const n of names) {
    const i = header.findIndex((h) => h.startsWith(n) || h.includes(n));
    if (i >= 0) return i;
  }
  return -1;
}

export function parseWorkbook(sheets: SheetInput[]): ImportResult {
  const rows: ImportRow[] = [];
  const problems: string[] = [];
  const summary: ImportResult['sheets'] = [];

  for (const { sheet, data } of sheets) {
    const month = monthFromSheetName(sheet);
    // Procura a linha de cabeçalho nas 15 primeiras linhas
    const hIdx = data.slice(0, 15).findIndex((r) => (r ?? []).some((c) => normalize(c).startsWith('venc')) && (r ?? []).some((c) => normalize(c).startsWith('valor')));
    if (hIdx < 0) {
      summary.push({ name: sheet, count: 0, month });
      problems.push(`Aba "${sheet}": não encontrei as colunas Vencimento e Valor — aba ignorada.`);
      continue;
    }
    const header = data[hIdx].map((c) => normalize(c));
    const c = {
      due: findCol(header, COLS.due),
      desc: findCol(header, COLS.desc),
      cat: findCol(header, COLS.cat),
      value: findCol(header, COLS.value),
      paidAt: findCol(header, COLS.paidAt),
      status: findCol(header, COLS.status),
    };
    if (c.paidAt === c.due) c.paidAt = -1;
    let count = 0;
    for (let i = hIdx + 1; i < data.length; i++) {
      const r = data[i] ?? [];
      const desc = String(r[c.desc] ?? '').trim();
      const rawValue = r[c.value];
      if (!desc && (rawValue == null || rawValue === '')) continue; // linha vazia
      if (/^total/i.test(normalize(desc)) || /^total/i.test(normalize(r[c.due]))) continue; // linha de total
      const amount = typeof rawValue === 'number' ? Math.round(rawValue * 100) / 100 : parseMoney(String(rawValue ?? ''));
      const due = toISODate(r[c.due], month);
      if (!desc || Number.isNaN(amount) || !due) {
        problems.push(`Aba "${sheet}", linha ${i + 1}: ${!desc ? 'sem descrição' : Number.isNaN(amount) ? 'valor inválido' : 'data de vencimento inválida'} — ignorada.`);
        continue;
      }
      const statusText = c.status >= 0 ? normalize(r[c.status]) : '';
      let paidAt = c.paidAt >= 0 ? toISODate(r[c.paidAt], month) : null;
      const paid = !!paidAt || /^(pago|paga|ok|quitad|sim|pg)/.test(statusText);
      if (paid && !paidAt) paidAt = due;
      if (/^(pendente|nao|aberto|a pagar|em aberto)/.test(statusText)) paidAt = null;
      rows.push({
        sheet,
        line: i + 1,
        due_date: due,
        description: desc,
        category: c.cat >= 0 ? String(r[c.cat] ?? '').trim() : '',
        amount,
        paid_at: paidAt,
        paid: !!paidAt,
      });
      count++;
    }
    summary.push({ name: sheet, count, month });
  }
  return { rows, problems, sheets: summary };
}

/** Chave para não importar a mesma conta duas vezes */
export function importKey(r: { due_date: string; description: string; amount: number }) {
  return `${r.due_date}|${normalize(r.description)}|${Number(r.amount).toFixed(2)}`;
}
