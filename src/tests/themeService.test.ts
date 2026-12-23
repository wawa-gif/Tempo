import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_THEMES,
  applyThemeToDocument,
  autoFixPaletteContrast,
  deriveThemeCssVars,
  evaluateThemeContrast,
  generateHarmonizedPalette,
  getContrastRatio,
  parseCustomThemeJson,
  pickReadableInk,
} from '@/services/theme/themeService';
import { buildDefaultPreferences } from '@/services/database/seedDefaults';
import type { CustomTheme } from '@/types/domain';

describe('themeService', () => {
  it('provides 10 curated built-in themes (6 light, 4 dark) all meeting AA text contrast', () => {
    expect(BUILT_IN_THEMES).toHaveLength(10);
    expect(BUILT_IN_THEMES.filter((t) => t.mode === 'light')).toHaveLength(6);
    expect(BUILT_IN_THEMES.filter((t) => t.mode === 'dark')).toHaveLength(4);

    for (const theme of BUILT_IN_THEMES) {
      const check = evaluateThemeContrast(theme.palette);
      expect(check.inkOnSurface.ratio, `${theme.name} ink/surface`).toBeGreaterThanOrEqual(4.5);
      expect(check.inkOnBg.ratio, `${theme.name} ink/bg`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('auto-fixes low contrast palettes and chooses readable button ink', () => {
    expect(pickReadableInk('#0F1520')).toBe('#FFFFFF');
    expect(pickReadableInk('#F6F5ED')).toBe('#161B18');

    const badPalette = {
      bg: '#FFFFFF',
      sidebar: '#F0F0F0',
      surface: '#FFFFFF',
      ink: '#CCCCCC', // very low contrast!
      accent: '#728E6B',
    };
    expect(getContrastRatio(badPalette.ink, badPalette.surface)).toBeLessThan(2);

    const fixed = autoFixPaletteContrast(badPalette, 'light');
    expect(getContrastRatio(fixed.ink, fixed.surface)).toBeGreaterThanOrEqual(5.5);
    expect(getContrastRatio(fixed.ink, fixed.bg)).toBeGreaterThanOrEqual(5.5);
  });

  it('derives complete CSS variables and generates readable harmonized palettes', () => {
    const lightGen = generateHarmonizedPalette('light');
    const darkGen = generateHarmonizedPalette('dark');
    expect(evaluateThemeContrast(lightGen).inkOnSurface.ratio).toBeGreaterThanOrEqual(4.5);
    expect(evaluateThemeContrast(darkGen).inkOnSurface.ratio).toBeGreaterThanOrEqual(4.5);

    const vars = deriveThemeCssVars({ mode: 'dark', palette: darkGen });
    expect(vars['--bg']).toBe(darkGen.bg);
    expect(vars['--accent-ink']).toBeDefined();
    expect(vars['--shadow-lg']).toBeDefined();
  });

  it('validates imported theme JSON safely', () => {
    const valid = parseCustomThemeJson(
      JSON.stringify({
        name: 'Kyoto Rain',
        mode: 'dark',
        palette: {
          bg: '#182026',
          sidebar: '#1E2830',
          surface: '#24303A',
          ink: '#E6EDF2',
          accent: '#7CB3B8',
        },
      }),
    );
    expect(valid.name).toBe('Kyoto Rain');
    expect(valid.mode).toBe('dark');
    expect(valid.palette.accent).toBe('#7CB3B8');

    expect(() => parseCustomThemeJson('{"name":"Broken"}')).toThrow();
    expect(() =>
      parseCustomThemeJson(
        JSON.stringify({
          palette: {
            bg: 'not-a-color',
            sidebar: '#111111',
            surface: '#222222',
            ink: '#FFFFFF',
            accent: '#728E6B',
          },
        }),
      ),
    ).toThrow();
  });

  it('applies custom theme vars to documentElement and clears them cleanly when returning to built-in', () => {
    const custom: CustomTheme = {
      id: 'theme_test',
      name: 'Tea Room',
      mode: 'light',
      palette: {
        bg: '#F4F1EA',
        sidebar: '#E8E2D5',
        surface: '#FFFDF8',
        ink: '#2F2A24',
        accent: '#8B6F4E',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const prefs = {
      ...buildDefaultPreferences(),
      theme: 'custom' as const,
      activeCustomThemeId: custom.id,
      customThemes: [custom],
    };

    applyThemeToDocument(prefs);
    expect(document.documentElement.getAttribute('data-theme')).toBe('custom');
    expect(document.documentElement.style.getPropertyValue('--bg')).toBe('#F4F1EA');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#8B6F4E');

    // Switch back to built-in Sakura theme -> stale inline vars must be removed
    applyThemeToDocument({ ...prefs, theme: 'sakura', activeCustomThemeId: undefined });
    expect(document.documentElement.getAttribute('data-theme')).toBe('sakura');
    expect(document.documentElement.style.getPropertyValue('--bg')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('');
  });
});
