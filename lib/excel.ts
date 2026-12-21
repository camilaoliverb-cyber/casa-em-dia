// Gera a planilha .xlsx dos lançamentos e entrega ao celular (compartilhar/abrir) ou baixa no computador.
import type { SpendRow } from './reports';
import { SHEET_HEADER, toSheetRows } from './reports';
import type { Category } from './types';

const MONEY = '"R$" #,##0.00';
const DATE = 'dd/mm/yyyy';

export async function buildXlsx(rows: SpendRow[], categories: Category[], name: (id: string) => string, sheetName: string) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const head = SHEET_HEADER.map((h) => ({ value: h, fontWeight: 'bold' as const, backgroundColor: '#1e3a8a', textColor: '#ffffff' }));
  const body = toSheetRows(rows, categories, name).map((r) => [
    r[0] ? { value: r[0], type: Date, format: DATE } : null,
    { value: r[1], type: String },
    { value: r[2], type: String },
    { value: r[3], type: String },
    { value: r[4], type: String },
    { value: r[5], type: String },
    { value: r[6], type: String },
    { value: r[7], type: Number, format: MONEY },
    r[8] ? { value: r[8], type: Date, format: DATE } : null,
    { value: r[9], type: String },
  ]);
  const last = body.length + 1;
  const total = [
    null, { value: 'Total', fontWeight: 'bold' as const }, null, null, null, null, null,
    { value: `SUM(H2:H${last})`, type: 'Formula' as const, format: MONEY, fontWeight: 'bold' as const },
    null, null,
  ];
  const columns = [12, 32, 18, 20, 9, 16, 9, 14, 16, 10].map((width) => ({ width }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return writeExcelFile([head, ...body, total] as any, { columns, sheet: sheetName.slice(0, 31), stickyRowsCount: 1, fontFamily: 'Arial', fontSize: 11 } as any).toBlob();
}

/** No celular abre o menu "Compartilhar/Abrir com" (Excel, Planilhas, WhatsApp…); no computador baixa o arquivo. */
export async function deliverFile(blob: Blob, fileName: string) {
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const file = new File([blob], fileName, { type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (mobile && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: fileName });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // se o compartilhamento falhar, tenta baixar
    }
  }
  const url = URL.createObjectURL(new Blob([blob], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}
