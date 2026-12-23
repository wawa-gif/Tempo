import type { CustomTheme, CustomThemePalette, ThemeId, UserPreferences } from '@/types/domain';

export interface BuiltInThemeMeta {
  id: Exclude<ThemeId, 'custom'>;
  name: string;
  desc: string;
  mode: 'light' | 'dark';
  palette: CustomThemePalette;
}

export const BUILT_IN_THEMES: BuiltInThemeMeta[] = [
  {
    id: 'matcha',
    name: 'Matcha',
    desc: 'Calm sage & warm parchment',
    mode: 'light',
    palette: {
      bg: '#F6F5ED',
      sidebar: '#E5E9DD',
      surface: '#FFFFFF',
      ink: '#354237',
      accent: '#728E6B',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    desc: 'Warm cream & espresso brown',
    mode: 'light',
    palette: {
      bg: '#FAF6EF',
      sidebar: '#EFE8DC',
      surface: '#FFFDF9',
      ink: '#332B23',
      accent: '#B06D43',
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    desc: 'Muted coastal mist & blue',
    mode: 'light',
    palette: {
      bg: '#F0F5F7',
      sidebar: '#DFEAEE',
      surface: '#FFFFFF',
      ink: '#1F3640',
      accent: '#3E7E94',
    },
  },
  {
    id: 'lavender',
    name: 'Lavender',
    desc: 'Soft mist & muted violet',
    mode: 'light',
    palette: {
      bg: '#F6F4FA',
      sidebar: '#EAE5F4',
      surface: '#FFFFFF',
      ink: '#322B42',
      accent: '#7E68AF',
    },
  },
  {
    id: 'sakura',
    name: 'Sakura',
    desc: 'Warm blossom ivory & rose',
    mode: 'light',
    palette: {
      bg: '#FBF5F6',
      sidebar: '#F3E7EA',
      surface: '#FFFDFE',
      ink: '#3E2A31',
      accent: '#B85D78',
    },
  },
  {
    id: 'terracotta',
    name: 'Terracotta',
    desc: 'Sunlit clay & soft linen',
    mode: 'light',
    palette: {
      bg: '#FBF4EC',
      sidebar: '#F1E4D5',
      surface: '#FFFDF9',
      ink: '#3C2820',
      accent: '#B85836',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    desc: 'Deep blue-gray for late nights',
    mode: 'dark',
    palette: {
      bg: '#0F1520',
      sidebar: '#141C2B',
      surface: '#1B2436',
      ink: '#E8EEF7',
      accent: '#7AA6F5',
    },
  },
  {
    id: 'forest',
    name: 'Forest',
    desc: 'Deep pine & soft moss',
    mode: 'dark',
    palette: {
      bg: '#111915',
      sidebar: '#16211B',
      surface: '#1C2A22',
      ink: '#E6EFE8',
      accent: '#7DB88B',
    },
  },
  {
    id: 'espresso',
    name: 'Espresso',
    desc: 'Warm roast & amber glow',
    mode: 'dark',
    palette: {
      bg: '#171311',
      sidebar: '#201A17',
      surface: '#28211D',
      ink: '#F2EAE2',
      accent: '#D8965E',
    },
  },
  {
    id: 'velvet',
    name: 'Velvet',
    desc: 'Obsidian plum & soft iris',
    mode: 'dark',
    palette: {
      bg: '#14111D',
      sidebar: '#1B1728',
      surface: '#241F35',
      ink: '#EDEAF7',
      accent: '#A78BFA',
    },
  },
];

export const CUSTOM_THEME_VAR_KEYS = [
  '--bg',
  '--sidebar',
  '--surface',
  '--surface-elevated',
  '--surface-subtle',
  '--ink',
  '--ink-strong',
  '--muted',
  '--subtle',
  '--border',
  '--border-strong',
  '--accent',
  '--accent-strong',
  '--accent-ink',
  '--accent-soft',
  '--accent-tint',
  '--accent-ring',
  '--danger',
  '--danger-soft',
  '--warning',
  '--warning-soft',
  '--info',
  '--info-soft',
  '--success',
  '--success-soft',
  '--free-bg',
  '--free-border',
  '--hatch-color',
  '--shadow-xs',
  '--shadow-sm',
  '--shadow-md',
  '--shadow-lg',
] as const;

/* ---------- Color math helpers ---------- */

export function normalizeHex(input: string, fallback = '#728E6B'): string {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`.toUpperCase();
  }
  return fallback.toUpperCase();
}

function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex).slice(1);
  return [
    parseInt(norm.slice(0, 2), 16),
    parseInt(norm.slice(2, 4), 16),
    parseInt(norm.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clampByte(r).toString(16).padStart(2, '0')}${clampByte(g).toString(16).padStart(2, '0')}${clampByte(b).toString(16).padStart(2, '0')}`.toUpperCase();
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const w = Math.max(0, Math.min(1, weightB));
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return rgbToHex(r1 + (r2 - r1) * w, g1 + (g2 - g1) * w, b1 + (b2 - b1) * w);
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isDarkHex(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.35;
}

export function pickReadableInk(backgroundHex: string): string {
  const whiteContrast = getContrastRatio('#FFFFFF', backgroundHex);
  const darkContrast = getContrastRatio('#161B18', backgroundHex);
  return whiteContrast >= darkContrast ? '#FFFFFF' : '#161B18';
}

export interface ContrastCheckItem {
  label: string;
  ratio: number;
  grade: 'AAA' | 'AA' | 'Low';
}

export function evaluateThemeContrast(palette: CustomThemePalette): {
  inkOnSurface: ContrastCheckItem;
  inkOnBg: ContrastCheckItem;
  accentButton: ContrastCheckItem;
  hasWarning: boolean;
} {
  const grade = (r: number): ContrastCheckItem['grade'] =>
    r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : 'Low';
  const accentInk = pickReadableInk(palette.accent);
  const inkOnSurfaceRatio = getContrastRatio(palette.ink, palette.surface);
  const inkOnBgRatio = getContrastRatio(palette.ink, palette.bg);
  const accentBtnRatio = getContrastRatio(accentInk, palette.accent);

  return {
    inkOnSurface: {
      label: 'Text / Surface',
      ratio: Number(inkOnSurfaceRatio.toFixed(1)),
      grade: grade(inkOnSurfaceRatio),
    },
    inkOnBg: {
      label: 'Text / Canvas',
      ratio: Number(inkOnBgRatio.toFixed(1)),
      grade: grade(inkOnBgRatio),
    },
    accentButton: {
      label: 'Accent Button',
      ratio: Number(accentBtnRatio.toFixed(1)),
      grade: grade(accentBtnRatio),
    },
    hasWarning: inkOnSurfaceRatio < 4.5 || inkOnBgRatio < 4.5 || accentBtnRatio < 4.5,
  };
}

export function autoFixPaletteContrast(
  palette: CustomThemePalette,
  mode: 'light' | 'dark',
): CustomThemePalette {
  let ink = normalizeHex(palette.ink);
  const target = mode === 'dark' ? '#F5F7FA' : '#161C18';
  for (let i = 0; i < 12; i++) {
    if (
      getContrastRatio(ink, palette.surface) >= 5.5 &&
      getContrastRatio(ink, palette.bg) >= 5.5
    ) {
      break;
    }
    ink = mixHex(ink, target, 0.25);
  }
  return {
    ...palette,
    bg: normalizeHex(palette.bg),
    sidebar: normalizeHex(palette.sidebar),
    surface: normalizeHex(palette.surface),
    ink,
    accent: normalizeHex(palette.accent),
  };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Generates a calm, harmonized palette (light or dark) with guaranteed AA contrast.
 */
export function generateHarmonizedPalette(mode: 'light' | 'dark'): CustomThemePalette {
  const hue = Math.floor(Math.random() * 360);
  if (mode === 'dark') {
    return autoFixPaletteContrast(
      {
        bg: hslToHex(hue, 0.22, 0.09),
        sidebar: hslToHex(hue, 0.22, 0.13),
        surface: hslToHex(hue, 0.2, 0.17),
        ink: hslToHex(hue, 0.18, 0.92),
        accent: hslToHex((hue + 14) % 360, 0.56, 0.66),
      },
      'dark',
    );
  }
  return autoFixPaletteContrast(
    {
      bg: hslToHex(hue, 0.26, 0.96),
      sidebar: hslToHex(hue, 0.24, 0.91),
      surface: '#FFFFFF',
      ink: hslToHex(hue, 0.24, 0.2),
      accent: hslToHex((hue + 10) % 360, 0.36, 0.44),
    },
    'light',
  );
}

export function deriveThemeCssVars(theme: Pick<CustomTheme, 'mode' | 'palette'>): Record<string, string> {
  const bg = normalizeHex(theme.palette.bg);
  const sidebar = normalizeHex(theme.palette.sidebar);
  const surface = normalizeHex(theme.palette.surface);
  const ink = normalizeHex(theme.palette.ink);
  const accent = normalizeHex(theme.palette.accent);
  const dark = theme.mode === 'dark';

  const surfaceElevated = dark ? mixHex(surface, '#FFFFFF', 0.06) : mixHex(surface, '#FFFFFF', 0.6);
  const surfaceSubtle = dark ? mixHex(bg, surface, 0.55) : mixHex(bg, sidebar, 0.65);
  const inkStrong = dark ? mixHex(ink, '#FFFFFF', 0.45) : mixHex(ink, '#000000', 0.35);
  const muted = dark ? mixHex(ink, bg, 0.3) : mixHex(ink, bg, 0.24);
  const subtle = dark ? mixHex(ink, bg, 0.48) : mixHex(ink, bg, 0.42);
  const accentInk = pickReadableInk(accent);
  const accentStrong = dark ? mixHex(accent, '#FFFFFF', 0.32) : mixHex(accent, '#000000', 0.26);

  const danger = normalizeHex(theme.palette.danger ?? (dark ? '#E2786D' : '#B84A3F'));
  const warning = normalizeHex(theme.palette.warning ?? (dark ? '#E0AD58' : '#B07625'));
  const info = dark ? '#69B1D9' : '#42708A';
  const success = dark ? '#6BC28C' : '#4A7852';

  return {
    '--bg': bg,
    '--sidebar': sidebar,
    '--surface': surface,
    '--surface-elevated': surfaceElevated,
    '--surface-subtle': surfaceSubtle,
    '--ink': ink,
    '--ink-strong': inkStrong,
    '--muted': muted,
    '--subtle': subtle,
    '--border': hexToRgba(ink, dark ? 0.14 : 0.12),
    '--border-strong': hexToRgba(ink, dark ? 0.26 : 0.22),
    '--accent': accent,
    '--accent-strong': accentStrong,
    '--accent-ink': accentInk,
    '--accent-soft': `color-mix(in srgb, ${accent} ${dark ? 20 : 14}%, transparent)`,
    '--accent-tint': `color-mix(in srgb, ${accent} ${dark ? 22 : 18}%, ${surface})`,
    '--accent-ring': `color-mix(in srgb, ${accent} ${dark ? 52 : 44}%, transparent)`,
    '--danger': danger,
    '--danger-soft': hexToRgba(danger, dark ? 0.16 : 0.11),
    '--warning': warning,
    '--warning-soft': hexToRgba(warning, dark ? 0.16 : 0.12),
    '--info': info,
    '--info-soft': hexToRgba(info, dark ? 0.16 : 0.12),
    '--success': success,
    '--success-soft': hexToRgba(success, dark ? 0.16 : 0.12),
    '--free-bg': hexToRgba(accent, dark ? 0.1 : 0.08),
    '--free-border': hexToRgba(accent, dark ? 0.34 : 0.3),
    '--hatch-color': hexToRgba(ink, dark ? 0.06 : 0.075),
    '--shadow-xs': dark ? '0 1px 2px rgba(0,0,0,0.35)' : '0 1px 2px rgba(28,36,30,0.04)',
    '--shadow-sm': dark ? '0 4px 12px rgba(0,0,0,0.38)' : '0 2px 8px rgba(28,36,30,0.05)',
    '--shadow-md': dark ? '0 10px 28px rgba(0,0,0,0.48)' : '0 8px 24px rgba(28,36,30,0.08)',
    '--shadow-lg': dark ? '0 22px 54px rgba(0,0,0,0.62)' : '0 18px 48px rgba(28,36,30,0.14)',
  };
}

export function clearCustomThemeVars(root: HTMLElement): void {
  for (const key of CUSTOM_THEME_VAR_KEYS) {
    root.style.removeProperty(key);
  }
  root.style.removeProperty('color-scheme');
}

export function applyThemeToDocument(
  preferences: UserPreferences,
  previewTheme?: CustomTheme | null,
): void {
  const root = document.documentElement;
  root.setAttribute('data-density', preferences.informationDensity || 'comfortable');
  root.setAttribute('data-font-scale', preferences.fontScale || 'default');
  root.setAttribute('data-reduced-motion', preferences.reducedMotion ? 'true' : 'false');

  const metaTheme = document.querySelector('meta[name="theme-color"]');

  // Resolve active custom theme (either live preview or saved selection)
  const activeCustom =
    previewTheme ??
    (preferences.theme === 'custom'
      ? (preferences.customThemes ?? []).find((t) => t.id === preferences.activeCustomThemeId) ??
        null
      : null);

  if (activeCustom) {
    root.setAttribute('data-theme', 'custom');
    const vars = deriveThemeCssVars(activeCustom);
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }
    root.style.setProperty('color-scheme', activeCustom.mode);
    if (metaTheme) metaTheme.setAttribute('content', vars['--bg'] ?? '#F6F5ED');
    return;
  }

  // Built-in theme: clear stale custom inline variables first
  clearCustomThemeVars(root);
  const builtIn =
    BUILT_IN_THEMES.find((t) => t.id === preferences.theme) ?? BUILT_IN_THEMES[0]!;
  root.setAttribute('data-theme', builtIn.id);

  if (preferences.accentColor) {
    root.style.setProperty('--accent', preferences.accentColor);
    root.style.setProperty('--accent-ink', pickReadableInk(preferences.accentColor));
  }

  if (metaTheme) {
    metaTheme.setAttribute('content', builtIn.palette.bg);
  }
}

export function parseCustomThemeJson(
  raw: string,
): Omit<CustomTheme, 'id' | 'createdAt' | 'updatedAt'> {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Theme JSON must be an object.');
  }
  const palette = parsed.palette as Record<string, unknown> | undefined;
  if (!palette || typeof palette !== 'object') {
    throw new Error('Theme JSON must contain a "palette" object.');
  }
  const isHex = (v: unknown): v is string =>
    typeof v === 'string' && /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v.trim());
  const keys = ['bg', 'sidebar', 'surface', 'ink', 'accent'] as const;
  for (const k of keys) {
    if (!isHex(palette[k])) {
      throw new Error(`Invalid or missing hex color for palette.${k}.`);
    }
  }
  const bg = normalizeHex(palette.bg as string);
  const mode: 'light' | 'dark' =
    parsed.mode === 'light' || parsed.mode === 'dark'
      ? parsed.mode
      : isDarkHex(bg)
        ? 'dark'
        : 'light';

  return {
    name:
      typeof parsed.name === 'string' && parsed.name.trim()
        ? parsed.name.trim().slice(0, 40)
        : 'Imported Theme',
    mode,
    palette: {
      bg,
      sidebar: normalizeHex(palette.sidebar as string),
      surface: normalizeHex(palette.surface as string),
      ink: normalizeHex(palette.ink as string),
      accent: normalizeHex(palette.accent as string),
    },
  };
}
