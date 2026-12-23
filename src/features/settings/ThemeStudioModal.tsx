import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Moon,
  Palette,
  Shuffle,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  BUILT_IN_THEMES,
  applyThemeToDocument,
  autoFixPaletteContrast,
  deriveThemeCssVars,
  evaluateThemeContrast,
  generateHarmonizedPalette,
  normalizeHex,
  parseCustomThemeJson,
} from '@/services/theme/themeService';
import { usePreferences } from '@/hooks/useLiveData';
import { useUndoStore } from '@/stores/undoStore';
import { cn, createId } from '@/lib/utils';
import type { CustomTheme, CustomThemePalette } from '@/types/domain';

const COLOR_FIELDS: { key: keyof Pick<CustomThemePalette, 'bg' | 'sidebar' | 'surface' | 'ink' | 'accent'>; label: string; hint: string }[] = [
  { key: 'bg', label: 'Canvas Background', hint: 'Main page backdrop' },
  { key: 'sidebar', label: 'Sidebar Rail', hint: 'Navigation surface' },
  { key: 'surface', label: 'Card Surface', hint: 'Cards, dialogs & panels' },
  { key: 'ink', label: 'Primary Text', hint: 'Headings & body copy' },
  { key: 'accent', label: 'Accent Color', hint: 'Buttons, ticks & highlights' },
];

export function ThemeStudioModal({
  open,
  initialTheme,
  onClose,
  onSave,
}: {
  open: boolean;
  initialTheme: CustomTheme | null;
  onClose: () => void;
  onSave: (theme: CustomTheme) => void;
}) {
  const preferences = usePreferences();
  const pushToast = useUndoStore((s) => s.pushToast);

  const [name, setName] = useState('My Theme');
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const [palette, setPalette] = useState<CustomThemePalette>({
    bg: '#F6F5ED',
    sidebar: '#E5E9DD',
    surface: '#FFFFFF',
    ink: '#354237',
    accent: '#728E6B',
  });
  const [previewLive, setPreviewLive] = useState(true);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');

  useEffect(() => {
    if (open) {
      if (initialTheme) {
        setName(initialTheme.name);
        setMode(initialTheme.mode);
        setPalette({ ...initialTheme.palette });
      } else {
        setName('My Custom Theme');
        setMode('light');
        setPalette({ ...BUILT_IN_THEMES[0]!.palette });
      }
      setShowImport(false);
      setImportText('');
      setImportError('');
      setPreviewLive(true);
    }
  }, [open, initialTheme]);

  const draftTheme: CustomTheme = useMemo(
    () => ({
      id: initialTheme?.id ?? 'preview',
      name: name.trim() || 'Untitled Theme',
      mode,
      palette,
      createdAt: initialTheme?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [initialTheme, name, mode, palette],
  );

  const contrast = useMemo(() => evaluateThemeContrast(palette), [palette]);
  const previewVars = useMemo(() => deriveThemeCssVars(draftTheme), [draftTheme]);

  // Apply draft live to the app shell while open, and restore saved theme on close
  useEffect(() => {
    if (!open) return;
    if (previewLive) {
      applyThemeToDocument(preferences, draftTheme);
    } else {
      applyThemeToDocument(preferences, null);
    }
    return () => {
      applyThemeToDocument(preferences, null);
    };
  }, [open, previewLive, draftTheme, preferences]);

  const setColor = (key: keyof CustomThemePalette, value: string) => {
    setPalette((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    const now = new Date().toISOString();
    const theme: CustomTheme = {
      id: initialTheme?.id ?? createId('theme'),
      name: name.trim() || 'My Theme',
      mode,
      palette: {
        bg: normalizeHex(palette.bg),
        sidebar: normalizeHex(palette.sidebar),
        surface: normalizeHex(palette.surface),
        ink: normalizeHex(palette.ink),
        accent: normalizeHex(palette.accent),
      },
      createdAt: initialTheme?.createdAt ?? now,
      updatedAt: now,
    };
    onSave(theme);
  };

  const handleCopyJson = async () => {
    const payload = JSON.stringify(
      { name: draftTheme.name, mode: draftTheme.mode, palette: draftTheme.palette },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(payload);
      pushToast({ message: 'Theme JSON copied to clipboard', tone: 'success' });
    } catch {
      pushToast({ message: 'Could not access clipboard', tone: 'warning' });
    }
  };

  const handleImportApply = () => {
    try {
      const imported = parseCustomThemeJson(importText);
      setName(imported.name);
      setMode(imported.mode);
      setPalette(imported.palette);
      setShowImport(false);
      setImportText('');
      setImportError('');
      pushToast({ message: `Loaded "${imported.name}"`, tone: 'success' });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid theme JSON.');
    }
  };

  const gradeBadge = (g: 'AAA' | 'AA' | 'Low') =>
    g === 'AAA' ? 'success' : g === 'AA' ? 'neutral' : 'warning';

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90dvh] overflow-y-auto tempo-scroll p-5 sm:p-6">
        <DialogHeader className="mb-4">
          <div className="flex items-center gap-2">
            <Palette className="h-4.5 w-4.5 text-[var(--accent-strong)]" />
            <DialogTitle className="text-lg">Theme Studio</DialogTitle>
          </div>
          <DialogDescription className="text-xs">
            Design your own Tempo palette with automatic muted ink, borders, and WCAG readability checks. Saved locally and included in JSON backups.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Theme name
                </span>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kyoto Rain"
                  maxLength={40}
                  aria-label="Custom theme name"
                  className="h-9 text-sm"
                />
              </label>

              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] block">
                  Surface mode
                </span>
                <div className="grid grid-cols-2 gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 h-9">
                  <button
                    type="button"
                    onClick={() => setMode('light')}
                    className={cn(
                      'flex items-center justify-center gap-1 rounded-[var(--radius-xs)] text-xs font-semibold cursor-pointer transition-all',
                      mode === 'light'
                        ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--muted)]',
                    )}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('dark')}
                    className={cn(
                      'flex items-center justify-center gap-1 rounded-[var(--radius-xs)] text-xs font-semibold cursor-pointer transition-all',
                      mode === 'dark'
                        ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--muted)]',
                    )}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    Dark
                  </button>
                </div>
              </div>
            </div>

            {/* Start from preset + Calm Shuffle */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Start from a preset
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="soft"
                  className="h-7 text-xs"
                  onClick={() => {
                    setPalette(generateHarmonizedPalette(mode));
                  }}
                >
                  <Shuffle className="h-3 w-3" />
                  Calm shuffle
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BUILT_IN_THEMES.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setMode(preset.mode);
                      setPalette({ ...preset.palette });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer transition-colors"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/15"
                      style={{ backgroundColor: preset.palette.accent }}
                    />
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            {/* 5 Core Color Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {COLOR_FIELDS.map(({ key, label, hint }) => {
                const value = palette[key] ?? '#728E6B';
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="color"
                        value={normalizeHex(value)}
                        onChange={(e) => setColor(key, e.target.value.toUpperCase())}
                        aria-label={`${label} color picker`}
                        className="h-8 w-8 shrink-0 rounded-[6px] border border-[var(--border-strong)] bg-transparent cursor-pointer p-0.5"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--ink-strong)] truncate">
                          {label}
                        </p>
                        <p className="text-[10px] text-[var(--muted)] truncate">{hint}</p>
                      </div>
                    </div>
                    <Input
                      value={value}
                      onChange={(e) => setColor(key, e.target.value)}
                      onBlur={() => setColor(key, normalizeHex(value))}
                      aria-label={`${label} hex`}
                      className="h-7 w-[86px] font-mono text-[11px] uppercase tabular-nums px-2"
                    />
                  </div>
                );
              })}
            </div>

            {/* Live WCAG Contrast Check */}
            <div
              className={cn(
                'rounded-[var(--radius-md)] border p-3 space-y-2',
                contrast.hasWarning
                  ? 'border-[var(--warning)]/50 bg-[var(--warning-soft)]/50'
                  : 'border-[var(--border)] bg-[var(--surface-subtle)]',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-strong)] flex items-center gap-1.5">
                  {contrast.hasWarning ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
                  )}
                  WCAG Readability Check
                </span>
                {contrast.hasWarning && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 text-[11px]"
                    onClick={() => setPalette(autoFixPaletteContrast(palette, mode))}
                  >
                    <Sparkles className="h-3 w-3" />
                    Auto-fix readability
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                {[contrast.inkOnSurface, contrast.inkOnBg, contrast.accentButton].map((c) => (
                  <div
                    key={c.label}
                    className="flex flex-col gap-0.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5"
                  >
                    <span className="text-[10px] text-[var(--muted)] truncate">{c.label}</span>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[var(--ink-strong)] tabular-nums">
                        {c.ratio}:1
                      </span>
                      <Badge variant={gradeBadge(c.grade)} className="text-[9px] px-1.5 py-0">
                        {c.grade}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Share / Import JSON */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => void handleCopyJson()}>
                  <Copy className="h-3 w-3" />
                  Copy JSON
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setShowImport((v) => !v)}
                >
                  <Upload className="h-3 w-3" />
                  Import JSON
                </Button>
              </div>
              {showImport && (
                <div className="space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5">
                  <Textarea
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder='{"name":"Nord","mode":"dark","palette":{"bg":"#2E3440","sidebar":"#242933","surface":"#3B4252","ink":"#ECEFF4","accent":"#88C0D0"}}'
                    className="min-h-[68px] font-mono text-[11px]"
                  />
                  {importError && <p className="text-[11px] text-[var(--danger)]">{importError}</p>}
                  <Button type="button" size="sm" variant="soft" className="h-7 text-xs" onClick={handleImportApply}>
                    <Download className="h-3 w-3" />
                    Load into editor
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Live Mini Preview */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
              <span className="text-xs font-semibold text-[var(--ink-strong)] flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
                Preview live on app
              </span>
              <Switch checked={previewLive} onCheckedChange={setPreviewLive} />
            </div>

            {/* Scoped mini Tempo workspace preview */}
            <div
              style={previewVars as React.CSSProperties}
              className="rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg)] text-[var(--ink)] overflow-hidden shadow-[var(--shadow-md)]"
            >
              <div className="grid grid-cols-12 min-h-[260px]">
                {/* Mini sidebar */}
                <div className="col-span-4 border-r border-[var(--border)] bg-[var(--sidebar)] p-2.5 space-y-2.5">
                  <div className="font-display text-xs font-extrabold text-[var(--ink-strong)]">
                    Tempo
                  </div>
                  <div
                    className="rounded-[6px] px-2 py-1 text-[10px] font-semibold text-center"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-ink)',
                    }}
                  >
                    + Capture
                  </div>
                  <div className="space-y-1 text-[10px]">
                    <div className="rounded-[5px] bg-[var(--surface)] border border-[var(--border)] px-2 py-1 font-semibold text-[var(--ink-strong)]">
                      Today
                    </div>
                    <div className="px-2 py-1 text-[var(--muted)]">Plan Week</div>
                    <div className="px-2 py-1 text-[var(--muted)]">Calendar</div>
                    <div className="px-2 py-1 text-[var(--muted)]">Academic</div>
                  </div>
                </div>

                {/* Mini main area */}
                <div className="col-span-8 p-3 space-y-2.5">
                  <div>
                    <p className="text-[9.5px] font-semibold uppercase tracking-wider text-[var(--accent-strong)]">
                      Today
                    </p>
                    <p className="font-display text-sm font-extrabold text-[var(--ink-strong)]">
                      Good afternoon.
                    </p>
                    <p className="text-[10px] text-[var(--muted)]">4h 30m free today</p>
                  </div>

                  <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-1">
                    <p className="text-[10.5px] font-bold text-[var(--ink-strong)]">
                      Finish portfolio refresh
                    </p>
                    <p className="text-[9.5px] text-[var(--muted)]">2:00 PM – 4:00 PM · Flexible</p>
                    <div className="flex items-center gap-1.5 pt-1">
                      <span
                        className="rounded-[5px] px-2 py-0.5 text-[9.5px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-strong)',
                        }}
                      >
                        Focus
                      </span>
                      <span
                        className="rounded-[5px] px-2 py-0.5 text-[9.5px] font-semibold"
                        style={{
                          backgroundColor: 'var(--warning-soft)',
                          color: 'var(--warning)',
                        }}
                      >
                        Due Fri
                      </span>
                    </div>
                  </div>

                  <div
                    className="rounded-[8px] border border-dashed px-2.5 py-2 text-[10px] font-semibold"
                    style={{
                      borderColor: 'var(--free-border)',
                      backgroundColor: 'var(--free-bg)',
                      color: 'var(--accent-strong)',
                    }}
                  >
                    1h 30m open window · Plan here
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-4 mt-4 border-t border-[var(--border)]">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="primary" onClick={handleSave}>
            <Check className="h-4 w-4" />
            Save & Apply Theme
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
