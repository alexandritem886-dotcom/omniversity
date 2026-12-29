import { describe, expect, it } from 'vitest';
import { nextTheme, THEMES, themeMeta } from './themes';

describe('themes', () => {
  it('ships the designed default plus the two requested palettes', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['atelier', 'plum', 'grove', 'electric']);

    const plum = themeMeta('plum');
    expect(plum.tagline).toBe('Imperial Blue · Dusty Plum · Shade Pink');
    expect(plum.swatches).toEqual(['#F5EFF2', '#1F3A73', '#7C5A80', '#D8A2B4', '#1B2340']);

    const grove = themeMeta('grove');
    const swatches = grove.swatches.map((s) => s.toUpperCase());
    // dark green, moss green, beige, rosy brown, midnight green, burgundy, royal purple
    expect(swatches).toEqual(['#EFE9DA', '#0F3D2E', '#2F5A3C', '#9E5B62', '#123B3B', '#6B2233', '#5B3A8C']);
    expect(swatches).toHaveLength(7);

    const electric = themeMeta('electric');
    expect(electric.tagline).toBe('Electric Blue · Burgundy · Porcelain · Brass');
    expect(electric.swatches.map((s) => s.toUpperCase())).toEqual(['#EEF2FB', '#1662F2', '#7A1F3D', '#C9963F', '#0E1430']);
  });

  it('cycles through all four themes and wraps around', () => {
    expect(nextTheme('atelier')).toBe('plum');
    expect(nextTheme('plum')).toBe('grove');
    expect(nextTheme('grove')).toBe('electric');
    expect(nextTheme('electric')).toBe('atelier');
  });

  it('falls back to the default theme for unknown ids', () => {
    expect(themeMeta('missing' as never).id).toBe('atelier');
  });

  it('each theme defines a theme-color and five or more swatches', () => {
    for (const t of THEMES) {
      expect(t.themeColor).toMatch(/^#[0-9A-F]{6}$/i);
      expect(t.swatches.length).toBeGreaterThanOrEqual(5);
      expect(t.description.length).toBeGreaterThan(20);
    }
  });
});
