'use client';

import { useState } from 'react';
import { brl } from '@/lib/money';
import type { Group } from '@/lib/reports';

/** Barras horizontais com rótulo e valor escritos (fácil de ler no celular) */
export function BarList({ groups, empty = 'Sem gastos neste mês.' }: { groups: Group[]; empty?: string }) {
  if (groups.length === 0) return <p className="muted">{empty}</p>;
  const max = Math.max(...groups.map((g) => g.amount));
  return (
    <div className="bars" role="list">
      {groups.map((g) => (
        <div className="bar-row" key={g.key} role="listitem" title={`${g.label}: ${brl(g.amount)}`}>
          <div className="row between">
            <span className="row" style={{ gap: 8, minWidth: 0 }}>
              {g.color && <span className="swatch" style={{ background: g.color }} />}
              <span className="ellipsis" style={{ fontWeight: 600 }}>{g.label}</span>
            </span>
            <span className="num" style={{ fontWeight: 700 }}>
              {brl(g.amount)} <span className="small muted">{Math.round(g.share * 100)}%</span>
            </span>
          </div>
          <div className="bar-track">
            <div className="bar" style={{ width: `${max ? (g.amount / max) * 100 : 0}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

type Col = { key: string; label: string; values: number[]; highlight?: boolean };

/**
 * Colunas por mês. Toque/passe o dedo numa coluna para ver o valor.
 * `series` dá nome a cada parte quando a coluna é empilhada.
 */
export function Columns({ cols, series, selectedKey }: { cols: Col[]; series: string[]; selectedKey?: string }) {
  const [sel, setSel] = useState<string | null>(selectedKey ?? null);
  const totals = cols.map((c) => c.values.reduce((a, b) => a + b, 0));
  const max = Math.max(1, ...totals);
  const active = cols.find((c) => c.key === sel) ?? cols.find((c) => c.highlight) ?? cols[cols.length - 1];
  const activeTotal = active ? active.values.reduce((a, b) => a + b, 0) : 0;
  const stacked = series.length > 1;

  return (
    <div className="viz-root">
      {stacked && (
        <div className="legend" style={{ marginTop: 0, marginBottom: 8 }}>
          {series.map((s, i) => (
            <span key={s} style={{ ['--c' as string]: `var(--series-${i + 1})` }}>{s}</span>
          ))}
        </div>
      )}
      <div className="tip" aria-live="polite">
        <strong>{active?.label}</strong>: <span className="num">{brl(activeTotal)}</span>
        {stacked && active && (
          <span className="small muted"> ({series.map((s, i) => `${s} ${brl(active.values[i])}`).join(' · ')})</span>
        )}
      </div>
      <div className="cols" role="img" aria-label="Gráfico de colunas por mês">
        {cols.map((c, ci) => (
          <button
            key={c.key}
            type="button"
            className="col"
            onClick={() => setSel(c.key)}
            onPointerEnter={() => setSel(c.key)}
            aria-pressed={active?.key === c.key}
            aria-label={`${c.label}: ${brl(totals[ci])}`}
          >
            <div className="col-stack" style={{ height: `${(totals[ci] / max) * 100}%` }}>
              {[...c.values].reverse().map((v, ri) => {
                const si = c.values.length - 1 - ri;
                if (v <= 0) return null;
                return (
                  <div
                    key={si}
                    className="col-seg"
                    style={{
                      flexGrow: v,
                      background: stacked ? `var(--series-${si + 1})` : c.highlight ? 'var(--series-1)' : 'var(--deemph)',
                    }}
                  />
                );
              })}
            </div>
            <span className="col-label">{c.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
