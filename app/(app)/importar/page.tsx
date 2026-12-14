'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useStore } from '@/lib/store';
import { supabase, errorMessage } from '@/lib/supabase';
import { importKey, normalize, parseWorkbook, type ImportResult } from '@/lib/importer';
import { brl, sum } from '@/lib/money';
import { fmtDate, monthKey, monthName } from '@/lib/dates';
import { PageHead } from '@/components/ui';
import { Icon } from '@/components/Icon';

const PALETTE = ['#16a34a', '#ea580c', '#0891b2', '#2563eb', '#db2777', '#dc2626', '#ca8a04', '#9333ea', '#0d9488', '#c026d3', '#64748b'];

export default function Importar() {
  const s = useStore();
  const [result, setResult] = useState<ImportResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ added: number; skipped: number } | null>(null);
  const currentMonth = monthKey(s.today);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setDone(null);
    setBusy(true);
    try {
      const { default: readXlsxFile } = await import('read-excel-file/browser');
      const sheets = await readXlsxFile(file);
      const r = parseWorkbook(sheets.map((x) => ({ sheet: x.sheet, data: x.data as unknown[][] })));
      setResult(r);
      // Por padrão importa só os meses que já passaram (os atuais/futuros o app já controla)
      setSelected(new Set(r.sheets.filter((sh) => sh.count > 0 && (!sh.month || sh.month < currentMonth)).map((sh) => sh.name)));
    } catch (err) {
      setError(`Não consegui ler o arquivo. Confira se é uma planilha .xlsx. (${errorMessage(err)})`);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  const rows = useMemo(() => (result?.rows ?? []).filter((r) => selected.has(r.sheet)), [result, selected]);
  const existing = useMemo(() => new Set(s.bills.map((b) => importKey({ due_date: b.due_date, description: b.description, amount: b.amount }))), [s.bills]);
  const newRows = rows.filter((r) => !existing.has(importKey(r)));
  const catByName = new Map(s.categories.map((c) => [normalize(c.name), c]));
  const newCats = [...new Set(newRows.map((r) => r.category).filter((c) => c && !catByName.has(normalize(c))))];

  async function runImport() {
    setBusy(true);
    setError('');
    try {
      const sb = supabase();
      // Cria categorias que ainda não existem
      if (newCats.length) {
        const { error } = await sb.from('categories').insert(newCats.map((name, i) => ({ name, color: PALETTE[(s.categories.length + i) % PALETTE.length], sort: s.categories.length + i + 1 })));
        if (error) throw error;
      }
      const { data: cats, error: ce } = await sb.from('categories').select('id, name');
      if (ce) throw ce;
      const ids = new Map((cats ?? []).map((c) => [normalize(c.name), c.id]));
      const records = newRows.map((r) => ({
        description: r.description,
        due_date: r.due_date,
        amount: r.amount,
        category_id: ids.get(normalize(r.category)) ?? null,
        paid_at: r.paid_at,
        source: 'planilha',
      }));
      for (let i = 0; i < records.length; i += 500) {
        const { error } = await sb.from('bills').insert(records.slice(i, i + 500));
        if (error) throw error;
      }
      await s.reload('bills', 'categories');
      setDone({ added: records.length, skipped: rows.length - records.length });
      setResult(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function undoImport() {
    if (!confirm('Apagar TODAS as contas que vieram da planilha?')) return;
    setBusy(true);
    const { error } = await supabase().from('bills').delete().eq('source', 'planilha');
    if (error) setError(errorMessage(error));
    await s.reload('bills');
    setDone(null);
    setBusy(false);
    s.toast('Importação desfeita');
  }
  const imported = s.bills.filter((b) => b.source === 'planilha').length;

  return (
    <main className="page">
      <PageHead title="Importar planilha" back="/configuracoes" />
      <section className="card">
        <p style={{ marginTop: 0 }}>
          Escolha o arquivo <strong>controle_pagamentos_mensal.xlsx</strong>. Cada aba (mês) vira contas no app, com vencimento, categoria, valor e se já foi paga.
        </p>
        <label className="btn primary block huge" style={{ cursor: 'pointer' }}>
          <Icon name="upload" /> {busy ? 'Lendo…' : 'Escolher planilha'}
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onFile} style={{ display: 'none' }} disabled={busy} />
        </label>
        <p className="hint">Colunas esperadas: Vencimento, O que será pago, Categoria, Valor (R$), Data do pagamento e Status.</p>
      </section>

      {error && <div className="error-box section">{error}</div>}

      {done && (
        <div className="card section" style={{ background: 'var(--green-bg)', color: 'var(--green-fg)' }}>
          <strong>Pronto! {done.added} contas importadas.</strong>
          {done.skipped > 0 && <div className="small">{done.skipped} já existiam e foram puladas.</div>}
          <Link href="/relatorios" className="btn block section">Ver nos relatórios</Link>
        </div>
      )}

      {result && (
        <>
          <section className="card">
            <h2>Quais meses importar?</h2>
            <p className="hint" style={{ marginTop: -6 }}>
              Deixei marcados os meses que já passaram. O mês atual e os próximos o app já controla com as contas fixas e os cartões. Se importar, pode ficar repetido.
            </p>
            <div className="list">
              {result.sheets.map((sh) => (
                <label key={sh.name} className="list-item" style={{ opacity: sh.count ? 1 : 0.5 }}>
                  <input
                    type="checkbox"
                    style={{ width: 24, height: 24 }}
                    disabled={!sh.count}
                    checked={selected.has(sh.name)}
                    onChange={(e) => {
                      const n = new Set(selected);
                      if (e.target.checked) n.add(sh.name);
                      else n.delete(sh.name);
                      setSelected(n);
                    }}
                  />
                  <div className="grow">
                    <strong>{sh.name}</strong>
                    <div className="small muted">
                      {sh.count} {sh.count === 1 ? "conta" : "contas"}{sh.month ? ` · ${monthName(sh.month)}` : ''} · {brl(sum(result.rows.filter((r) => r.sheet === sh.name).map((r) => r.amount)))}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </section>

          {result.problems.length > 0 && (
            <details className="card">
              <summary>{result.problems.length} linhas não puderam ser lidas</summary>
              <ul className="small">{result.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </details>
          )}

          <section className="card">
            <h2>Resumo</h2>
            <p style={{ margin: 0 }}>
              <strong>{newRows.length}</strong> contas novas ({brl(sum(newRows.map((r) => r.amount)))}), {newRows.filter((r) => r.paid).length} já pagas.
              {rows.length - newRows.length > 0 && <> {rows.length - newRows.length} já estão no app e serão puladas.</>}
            </p>
            {newCats.length > 0 && <p className="small muted">Categorias novas que serão criadas: {newCats.join(', ')}.</p>}
            <details style={{ marginTop: 8 }}>
              <summary className="link-btn" style={{ display: 'inline-block' }}>Conferir as contas</summary>
              <table className="data">
                <tbody>
                  {newRows.slice(0, 300).map((r, i) => (
                    <tr key={i}>
                      <td>{fmtDate(r.due_date)}</td>
                      <td>{r.description}<div className="small muted">{r.category || 'Sem categoria'} · {r.paid ? `pago ${fmtDate(r.paid_at)}` : 'pendente'}</div></td>
                      <td className="v">{brl(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
            <button className="btn primary block huge section" disabled={busy || newRows.length === 0} onClick={runImport}>
              {busy ? 'Importando…' : `Importar ${newRows.length} contas`}
            </button>
          </section>
        </>
      )}

      {imported > 0 && !result && (
        <section className="card">
          <p style={{ marginTop: 0 }}>{imported} contas vieram da planilha.</p>
          <button className="btn danger block" onClick={undoImport} disabled={busy}>Desfazer importação</button>
        </section>
      )}
    </main>
  );
}
