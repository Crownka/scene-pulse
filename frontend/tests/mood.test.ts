import { describe, expect, it } from 'vitest';
import { getMoodTheme, MOOD_ORDER, MOOD_THEMES } from '../src/lib/mood';

describe('mood themes', () => {
  it('defines distinct tactical visual palettes for all four scene moods', () => {
    expect(MOOD_ORDER).toEqual(['prep', 'infiltration', 'alert', 'escape']);

    const accentHexes = new Set<string>();
    const labels = new Set<string>();

    for (const mood of MOOD_ORDER) {
      const theme = getMoodTheme(mood);
      expect(theme).toBe(MOOD_THEMES[mood]);
      expect(theme.id).toBe(mood);
      expect(theme.label.length).toBeGreaterThan(0);
      expect(theme.accentHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(theme.accentGlowRgba).toContain('rgba(');
      expect(theme.topBarClass.length).toBeGreaterThan(0);
      expect(theme.badgeClass.length).toBeGreaterThan(0);
      expect(theme.poolSelectedClass.length).toBeGreaterThan(0);
      expect(theme.rollButtonClass.length).toBeGreaterThan(0);
      expect(theme.iconAccentClass.length).toBeGreaterThan(0);

      accentHexes.add(theme.accentHex);
      labels.add(theme.label);
    }

    expect(accentHexes.size).toBe(4);
    expect(labels.size).toBe(4);
  });

  it('maps expected Portuguese labels and color families across badges and dice controls', () => {
    expect(getMoodTheme('prep').label).toBe('Preparação');
    expect(getMoodTheme('prep').badgeClass).toContain('cyan');
    expect(getMoodTheme('prep').rollButtonClass).toContain('cyan');
    expect(getMoodTheme('prep').poolSelectedClass).toContain('cyan');

    expect(getMoodTheme('infiltration').label).toBe('Infiltração');
    expect(getMoodTheme('infiltration').badgeClass).toContain('emerald');
    expect(getMoodTheme('infiltration').rollButtonClass).toContain('emerald');
    expect(getMoodTheme('infiltration').poolSelectedClass).toContain('emerald');

    expect(getMoodTheme('alert').label).toBe('Alerta');
    expect(getMoodTheme('alert').badgeClass).toContain('amber');
    expect(getMoodTheme('alert').rollButtonClass).toContain('amber');
    expect(getMoodTheme('alert').poolSelectedClass).toContain('amber');

    expect(getMoodTheme('escape').label).toBe('Fuga');
    expect(getMoodTheme('escape').badgeClass).toContain('rose');
    expect(getMoodTheme('escape').rollButtonClass).toContain('rose');
    expect(getMoodTheme('escape').poolSelectedClass).toContain('rose');
  });
});
