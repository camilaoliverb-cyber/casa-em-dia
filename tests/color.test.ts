import { describe, expect, it } from 'vitest';
import { isLight } from '../lib/color';

describe('isLight', () => {
  it('cores claras pedem texto escuro', () => {
    for (const c of ['#f59e0b', '#00b1ea', '#11c76f', '#ffffff']) expect(isLight(c)).toBe(true);
  });
  it('cores escuras pedem texto branco', () => {
    for (const c of ['#820ad1', '#1e3a8a', '#e4002b', '#334155', '#0f766e']) expect(isLight(c)).toBe(false);
  });
  it('valor inválido não quebra', () => {
    expect(isLight(null)).toBe(false);
    expect(isLight('azul')).toBe(false);
  });
});
