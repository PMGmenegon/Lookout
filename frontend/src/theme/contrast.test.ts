import { describe, expect, it } from 'vitest';
import css from '../styles/tokens.css?raw';

const tokens = (block: string) => Object.fromEntries(
  [...block.matchAll(/(--lk-[\w-]+):\s*(#[\da-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]),
);
const dark = tokens(css.split('[data-theme="light"]')[0]);
const light = tokens(css.split('[data-theme="light"]')[1]);
function luminance(hex: string) {
  const [r, g, b] = hex.slice(1).match(/../g)!.map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}
function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}

describe.each([['dark', dark], ['light', light]] as const)('contraste AA %s', (_, palette) => {
  it.each(['--lk-text', '--lk-text-2', '--lk-text-3', '--lk-teal-300', '--lk-warning'])('%s legível nas superfícies', (fg) => {
    for (const bg of ['--lk-bg', '--lk-surface', '--lk-input-bg']) {
      expect(contrast(palette[fg], palette[bg]), `${fg} / ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it.each(['error', 'info', 'success'])('estado %s legível', (state) => {
    expect(contrast(palette[`--lk-${state}`], palette[`--lk-${state}-bg`])).toBeGreaterThanOrEqual(4.5);
  });
  it('botão legível também no hover e borda dos campos distinguível', () => {
    for (const bg of ['--lk-accent', '--lk-accent-hover']) {
      expect(contrast(palette['--lk-on-accent'], palette[bg])).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(palette['--lk-border-input'], palette['--lk-input-bg'])).toBeGreaterThanOrEqual(3);
  });
});
