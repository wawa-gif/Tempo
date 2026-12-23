import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Cloud,
  Compass,
  Copy,
  Download,
  HardDrive,
  Keyboard,
  Layers,
  Palette,
  Pencil,
  Plug,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePreferences, useSyncConflicts, useSyncOutbox } from '@/hooks/useLiveData';
import { resolveSyncConflict } from '@/services/sync/conflictResolver';
import { db } from '@/services/database/db';
import { loadSampleStudentData, removeSampleData } from '@/services/database/sampleData';
import { buildDefaultPreferences } from '@/services/database/seedDefaults';
import {
  downloadTextFile,
  exportTempoBackup,
  restoreTempoBackup,
} from '@/services/export/backupService';
import { exportCalendarToIcs, importIcsIntoTempo } from '@/services/export/icsService';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { cn, createId } from '@/lib/utils';
import type {
  CalendarViewMode,
  CustomTheme,
  DensityMode,
  FontScaleMode,
  TimeFormatMode,
} from '@/types/domain';
import { BUILT_IN_THEMES } from '@/services/theme/themeService';
import { ThemeStudioModal } from './ThemeStudioModal';
import { Button } from '@/components/ui/button';
import { Input, SelectNative } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

const ACCENT_SWATCHES = ['#728E6B', '#5B7894', '#B06D43', '#7E68AF', '#3E7E94', '#B85D78', '#B85836', '#8C7A4B'];

export function SettingsPage() {
  const preferences = usePreferences();
  const outbox = useSyncOutbox();
  const conflicts = useSyncConflicts();
  const pendingOutboxCount = outbox.filter((o) => !o.syncedAt).length;
  const openConflicts = conflicts.filter((c) => c.status === 'open');
  const setSpaceManagerOpen = useUiStore((s) => s.setSpaceManagerOpen);
  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const openTutorial = useUiStore((s) => s.openTutorial);
  const pushToast = useUndoStore((s) => s.pushToast);

  const [cloudUrl, setCloudUrl] = useState(preferences.cloudSync?.supabaseUrl ?? '');
  const [cloudKey, setCloudKey] = useState(preferences.cloudSync?.supabaseAnonKey ?? '');
  const [themeFilter, setThemeFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [studioOpen, setStudioOpen] = useState(false);
  const [editingTheme, setEditingTheme] = useState<CustomTheme | null>(null);

  const customThemes = preferences.customThemes ?? [];
  const filteredBuiltInThemes =
    themeFilter === 'all'
      ? BUILT_IN_THEMES
      : BUILT_IN_THEMES.filter((t) => t.mode === themeFilter);

  const handleSaveCustomTheme = async (theme: CustomTheme) => {
    const exists = customThemes.some((t) => t.id === theme.id);
    const nextList = exists
      ? customThemes.map((t) => (t.id === theme.id ? theme : t))
      : [...customThemes, theme];
    await updatePref({
      customThemes: nextList,
      theme: 'custom',
      activeCustomThemeId: theme.id,
      accentColor: undefined,
    });
    setStudioOpen(false);
    setEditingTheme(null);
    pushToast({
      message: `${exists ? 'Updated' : 'Saved'} theme "${theme.name}"`,
      tone: 'success',
    });
  };

  const handleDeleteCustomTheme = async (theme: CustomTheme) => {
    const prevList = [...customThemes];
    const prevActive = preferences.activeCustomThemeId;
    const prevTheme = preferences.theme;
    const nextList = customThemes.filter((t) => t.id !== theme.id);
    await updatePref({
      customThemes: nextList,
      ...(preferences.theme === 'custom' && preferences.activeCustomThemeId === theme.id
        ? { theme: 'matcha', activeCustomThemeId: undefined }
        : {}),
    });
    pushToast({
      message: `Deleted theme "${theme.name}"`,
      undo: async () => {
        await updatePref({
          customThemes: prevList,
          theme: prevTheme,
          activeCustomThemeId: prevActive,
        });
      },
    });
  };

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const icsInputRef = useRef<HTMLInputElement>(null);

  const [protLabel, setProtLabel] = useState('');
  const [protStart, setProtStart] = useState('12:00');
  const [protEnd, setProtEnd] = useState('13:00');

  const updatePref = async (patch: Partial<typeof preferences>) => {
    await db.userPreferences.update('default', {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleExportJson = async () => {
    const payload = await exportTempoBackup();
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `tempo-backup-${dateStamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
    pushToast({ message: 'JSON backup downloaded', tone: 'success' });
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = await restoreTempoBackup(parsed, 'replace');
      pushToast({
        message: 'Backup restored',
        description: `${result.activities} activities, ${result.sessions} sessions, ${result.projects} projects`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        message: 'Invalid backup file',
        description: err instanceof Error ? err.message : 'Could not restore JSON',
        tone: 'danger',
      });
    }
  };

  const handleExportIcs = async () => {
    const ics = await exportCalendarToIcs();
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`tempo-calendar-${dateStamp}.ics`, ics, 'text/calendar;charset=utf-8');
    pushToast({ message: 'Exported .ics calendar file', tone: 'success' });
  };

  const handleImportIcs = async (file: File) => {
    try {
      const text = await file.text();
      const count = await importIcsIntoTempo(text);
      pushToast({
        message: `Imported ${count} event${count === 1 ? '' : 's'} from .ics`,
        tone: 'success',
      });
    } catch {
      pushToast({ message: 'Could not read .ics file', tone: 'danger' });
    }
  };

  const handleAddProtected = async () => {
    if (!protLabel.trim()) return;
    await updatePref({
      protectedTime: [
        ...preferences.protectedTime,
        {
          id: createId('prot'),
          label: protLabel.trim(),
          days: [0, 1, 2, 3, 4, 5, 6],
          startTime: protStart,
          endTime: protEnd,
          enabled: true,
        },
      ],
    });
    setProtLabel('');
    pushToast({ message: 'Added protected time block', tone: 'success' });
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink-strong)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Personalize Tempo’s themes, planning hours, protected time, and local backups.
        </p>
      </header>

      {/* Appearance & Themes */}
      <section className="tempo-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--accent-strong)]" />
            Theme & Appearance
          </h2>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[11px]">
              {(['all', 'light', 'dark'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setThemeFilter(m)}
                  className={cn(
                    'rounded-[4px] px-2 py-0.5 font-semibold capitalize cursor-pointer transition-all',
                    themeFilter === m
                      ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink-strong)]',
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              variant="primary"
              className="h-7 text-xs"
              onClick={() => {
                setEditingTheme(null);
                setStudioOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Design custom theme
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredBuiltInThemes.map((t) => {
            const active = preferences.theme === t.id;
            return (
              <div
                key={t.id}
                className={cn(
                  'group relative flex items-center gap-3 rounded-[var(--radius-md)] border p-3 text-left transition-all',
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ring)]'
                    : 'border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]',
                )}
              >
                <button
                  type="button"
                  onClick={() =>
                    void updatePref({
                      theme: t.id,
                      activeCustomThemeId: undefined,
                      accentColor: undefined,
                    })
                  }
                  className="flex flex-1 items-center gap-3 min-w-0 text-left cursor-pointer"
                >
                  <div
                    className="h-10 w-12 shrink-0 rounded-[var(--radius-sm)] border border-black/15 overflow-hidden flex"
                    style={{ backgroundColor: t.palette.bg }}
                  >
                    <span className="w-3.5 h-full shrink-0" style={{ backgroundColor: t.palette.sidebar }} />
                    <span className="flex-1 flex items-center justify-center">
                      <span
                        className="h-4 w-4 rounded-full"
                        style={{ backgroundColor: t.palette.accent }}
                      />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold text-[var(--ink-strong)] truncate">{t.name}</p>
                      <span className="text-[9.5px] font-semibold uppercase text-[var(--muted)]">
                        {t.mode}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted)] truncate">{t.desc}</p>
                  </div>
                </button>
                <button
                  type="button"
                  title={`Customize ${t.name}`}
                  aria-label={`Customize ${t.name}`}
                  onClick={() => {
                    const now = new Date().toISOString();
                    setEditingTheme({
                      id: createId('theme'),
                      name: `${t.name} Custom`,
                      mode: t.mode,
                      palette: { ...t.palette },
                      createdAt: now,
                      updatedAt: now,
                    });
                    setStudioOpen(true);
                  }}
                  className="rounded-[var(--radius-xs)] p-1.5 text-[var(--muted)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer transition-opacity shrink-0"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* User Custom Themes */}
        <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Your Custom Themes ({customThemes.length})
            </h3>
          </div>

          {customThemes.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">
              No custom themes yet. Click <strong>Design custom theme</strong> (or the pencil icon on any preset) to craft your own palette.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {customThemes.map((ct) => {
                const active =
                  preferences.theme === 'custom' && preferences.activeCustomThemeId === ct.id;
                return (
                  <div
                    key={ct.id}
                    className={cn(
                      'flex flex-col gap-2 rounded-[var(--radius-md)] border p-3 transition-all',
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ring)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        void updatePref({
                          theme: 'custom',
                          activeCustomThemeId: ct.id,
                          accentColor: undefined,
                        })
                      }
                      className="flex items-center gap-3 text-left cursor-pointer min-w-0"
                    >
                      <div
                        className="h-9 w-12 shrink-0 rounded-[var(--radius-sm)] border border-black/15 overflow-hidden flex"
                        style={{ backgroundColor: ct.palette.bg }}
                      >
                        <span className="w-3.5 h-full" style={{ backgroundColor: ct.palette.sidebar }} />
                        <span className="flex-1 flex items-center justify-center">
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{ backgroundColor: ct.palette.accent }}
                          />
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--ink-strong)] truncate">
                          {ct.name}
                        </p>
                        <p className="text-[10px] uppercase font-semibold text-[var(--muted)]">
                          {ct.mode} · custom
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center justify-end gap-1 pt-1 border-t border-[var(--border)]">
                      <button
                        type="button"
                        aria-label={`Edit ${ct.name}`}
                        onClick={() => {
                          setEditingTheme(ct);
                          setStudioOpen(true);
                        }}
                        className="rounded p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Duplicate ${ct.name}`}
                        onClick={async () => {
                          const now = new Date().toISOString();
                          const copy: CustomTheme = {
                            ...ct,
                            id: createId('theme'),
                            name: `${ct.name} (copy)`,
                            palette: { ...ct.palette },
                            createdAt: now,
                            updatedAt: now,
                          };
                          await updatePref({ customThemes: [...customThemes, copy] });
                          pushToast({ message: `Duplicated "${ct.name}"`, tone: 'success' });
                        }}
                        className="rounded p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Copy JSON for ${ct.name}`}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              JSON.stringify(
                                { name: ct.name, mode: ct.mode, palette: ct.palette },
                                null,
                                2,
                              ),
                            );
                            pushToast({ message: `Copied "${ct.name}" JSON`, tone: 'success' });
                          } catch {
                            pushToast({ message: 'Clipboard unavailable', tone: 'warning' });
                          }
                        }}
                        className="rounded p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${ct.name}`}
                        onClick={() => void handleDeleteCustomTheme(ct)}
                        className="rounded p-1 text-[var(--muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--muted)]">Custom accent</span>
            {ACCENT_SWATCHES.map((c) => (
              <button
                key={c}
                onClick={() => void updatePref({ accentColor: c })}
                aria-label={`Set accent ${c}`}
                className={cn(
                  'h-5 w-5 rounded-full cursor-pointer transition-transform',
                  preferences.accentColor === c && 'ring-2 ring-offset-2 ring-[var(--ink-strong)] scale-110',
                )}
                style={{ backgroundColor: c }}
              />
            ))}
            {preferences.accentColor && (
              <button
                onClick={() => void updatePref({ accentColor: undefined })}
                className="text-xs text-[var(--muted)] hover:underline ml-1 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Information density</span>
            <SelectNative
              value={preferences.informationDensity}
              onChange={(e) =>
                void updatePref({ informationDensity: e.target.value as DensityMode })
              }
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </SelectNative>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Typography scale</span>
            <SelectNative
              value={preferences.fontScale}
              onChange={(e) => void updatePref({ fontScale: e.target.value as FontScaleMode })}
            >
              <option value="small">Compact</option>
              <option value="default">Standard</option>
              <option value="large">Relaxed (larger)</option>
            </SelectNative>
          </label>
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 self-end">
            <span className="text-xs font-medium text-[var(--ink-strong)]">Reduced motion</span>
            <Switch
              checked={preferences.reducedMotion}
              onCheckedChange={(v) => void updatePref({ reducedMotion: v })}
            />
          </div>
        </div>
      </section>

      {/* Personal & Calendar Preferences */}
      <section className="tempo-card p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-[var(--ink-strong)]">
          Personal & Calendar Defaults
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Your name (greeting)</span>
            <Input
              value={preferences.userName}
              placeholder="Optional"
              onChange={(e) => void updatePref({ userName: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Time zone</span>
            <Input
              value={preferences.timeZone}
              onChange={(e) => void updatePref({ timeZone: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Time format</span>
            <SelectNative
              value={preferences.timeFormat}
              onChange={(e) => void updatePref({ timeFormat: e.target.value as TimeFormatMode })}
            >
              <option value="12h">12-hour (2:00 PM)</option>
              <option value="24h">24-hour (14:00)</option>
            </SelectNative>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Week starts on</span>
            <SelectNative
              value={String(preferences.weekStart)}
              onChange={(e) =>
                void updatePref({ weekStart: (e.target.value === '0' ? 0 : 1) })
              }
            >
              <option value="1">Monday</option>
              <option value="0">Sunday</option>
            </SelectNative>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Default calendar view</span>
            <SelectNative
              value={preferences.defaultCalendarView}
              onChange={(e) =>
                void updatePref({ defaultCalendarView: e.target.value as CalendarViewMode })
              }
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
              <option value="agenda">Agenda</option>
              <option value="availability">Availability</option>
              <option value="workload">Workload</option>
            </SelectNative>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Travel buffer (min)</span>
            <Input
              type="number"
              min={0}
              max={60}
              step={5}
              value={preferences.travelBufferMinutes}
              onChange={(e) =>
                void updatePref({ travelBufferMinutes: Math.max(0, parseInt(e.target.value || '0', 10)) })
              }
              className="tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Planning start</span>
            <Input
              type="time"
              value={preferences.planningHours.start}
              onChange={(e) =>
                void updatePref({
                  planningHours: { ...preferences.planningHours, start: e.target.value },
                })
              }
              className="tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[var(--muted)]">Planning end</span>
            <Input
              type="time"
              value={preferences.planningHours.end}
              onChange={(e) =>
                void updatePref({
                  planningHours: { ...preferences.planningHours, end: e.target.value },
                })
              }
              className="tabular-nums"
            />
          </label>
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 self-end">
            <span className="text-xs font-medium text-[var(--ink-strong)]">Collapse quiet hours</span>
            <Switch
              checked={preferences.collapseSleepingHours}
              onCheckedChange={(v) => void updatePref({ collapseSleepingHours: v })}
            />
          </div>
        </div>
      </section>

      {/* Protected Personal Time */}
      <section className="tempo-card p-5 space-y-3.5">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--accent-strong)]" />
            Protected Personal Time
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Availability Mode and Find Time respect these rest boundaries automatically.
          </p>
        </div>

        <div className="space-y-2">
          {preferences.protectedTime.map((block) => (
            <div
              key={block.id}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs"
            >
              <div>
                <p className="font-semibold text-[var(--ink-strong)]">{block.label}</p>
                <p className="text-[var(--muted)] tabular-nums">
                  {block.startTime} – {block.endTime}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={block.enabled}
                  onCheckedChange={(enabled) =>
                    void updatePref({
                      protectedTime: preferences.protectedTime.map((b) =>
                        b.id === block.id ? { ...b, enabled } : b,
                      ),
                    })
                  }
                />
                <button
                  onClick={() =>
                    void updatePref({
                      protectedTime: preferences.protectedTime.filter((b) => b.id !== block.id),
                    })
                  }
                  aria-label={`Remove ${block.label}`}
                  className="text-[var(--muted)] hover:text-[var(--danger)] p-1 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <Input
            placeholder="Label (e.g., Lunch break)"
            value={protLabel}
            onChange={(e) => setProtLabel(e.target.value)}
            className="flex-1 min-w-[160px] h-8 text-xs"
          />
          <Input
            type="time"
            value={protStart}
            onChange={(e) => setProtStart(e.target.value)}
            className="w-28 h-8 text-xs tabular-nums"
          />
          <Input
            type="time"
            value={protEnd}
            onChange={(e) => setProtEnd(e.target.value)}
            className="w-28 h-8 text-xs tabular-nums"
          />
          <Button size="sm" variant="soft" className="h-8" onClick={() => void handleAddProtected()}>
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </div>
      </section>

      {/* Tutorial & Keyboard Shortcuts */}
      <section className="tempo-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
            <Compass className="h-4 w-4 text-[var(--accent-strong)]" />
            Tutorial & Keyboard Shortcuts
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Replay the 7-step interactive tour or view keyboard shortcuts & scheduling visual legend (press ? anytime).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => openTutorial('guides')}>
            How-To Guides
          </Button>
          <Button variant="outline" size="sm" onClick={() => openTutorial('reference')}>
            <Keyboard className="h-3.5 w-3.5" />
            View Shortcuts
          </Button>
          <Button variant="soft" size="sm" onClick={() => openTutorial('tour', 0)}>
            <Compass className="h-3.5 w-3.5" />
            Start Interactive Tour
          </Button>
        </div>
      </section>

      {/* Connected Apps */}
      <section className="tempo-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
            <Plug className="h-4 w-4 text-[var(--accent-strong)]" />
            Gmail, Canvas & External Deadlines
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Sync deadlines from Canvas LMS, Gmail, Google Calendar, Outlook, or pasted syllabi.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setActiveNav('connections')}>
          Open Connections
        </Button>
      </section>

      {/* Life Spaces */}
      <section className="tempo-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
            <Layers className="h-4 w-4 text-[var(--accent-strong)]" />
            Life Spaces & Categories
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Customize colors, icons, names, and nested categories across Tempo.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setSpaceManagerOpen(true)}>
          Manage spaces
        </Button>
      </section>

      {/* Reminders & Notifications */}
      <section className="tempo-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
              <Bell className="h-4 w-4 text-[var(--accent-strong)]" />
              Reminders & Quiet Hours
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Deduplicated in-app alerts while Tempo is open. Browser notifications work only in active tabs (no background push server is configured).
            </p>
          </div>
          <Switch
            checked={Boolean(preferences.reminders?.enabled)}
            onCheckedChange={(enabled) =>
              void updatePref({
                reminders: {
                  enabled,
                  eventLeadMinutes: preferences.reminders?.eventLeadMinutes ?? 15,
                  deadlineLeadHours: preferences.reminders?.deadlineLeadHours ?? 24,
                  browserNotifications: preferences.reminders?.browserNotifications ?? false,
                  quietHours: preferences.reminders?.quietHours ?? { start: '22:00', end: '07:00' },
                },
              })
            }
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-[var(--muted)]">Event lead (min)</span>
            <Input
              type="number"
              min={1}
              max={120}
              value={preferences.reminders?.eventLeadMinutes ?? 15}
              onChange={(e) =>
                void updatePref({
                  reminders: {
                    ...(preferences.reminders ?? {
                      enabled: true,
                      eventLeadMinutes: 15,
                      deadlineLeadHours: 24,
                      browserNotifications: false,
                      quietHours: { start: '22:00', end: '07:00' },
                    }),
                    eventLeadMinutes: Math.max(1, Number(e.target.value) || 15),
                  },
                })
              }
              className="h-8 text-xs tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[var(--muted)]">Deadline lead (hrs)</span>
            <Input
              type="number"
              min={1}
              max={168}
              value={preferences.reminders?.deadlineLeadHours ?? 24}
              onChange={(e) =>
                void updatePref({
                  reminders: {
                    ...(preferences.reminders ?? {
                      enabled: true,
                      eventLeadMinutes: 15,
                      deadlineLeadHours: 24,
                      browserNotifications: false,
                      quietHours: { start: '22:00', end: '07:00' },
                    }),
                    deadlineLeadHours: Math.max(1, Number(e.target.value) || 24),
                  },
                })
              }
              className="h-8 text-xs tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[var(--muted)]">Quiet start</span>
            <Input
              type="time"
              value={preferences.reminders?.quietHours?.start ?? '22:00'}
              onChange={(e) =>
                void updatePref({
                  reminders: {
                    ...(preferences.reminders ?? {
                      enabled: true,
                      eventLeadMinutes: 15,
                      deadlineLeadHours: 24,
                      browserNotifications: false,
                      quietHours: { start: '22:00', end: '07:00' },
                    }),
                    quietHours: {
                      start: e.target.value,
                      end: preferences.reminders?.quietHours?.end ?? '07:00',
                    },
                  },
                })
              }
              className="h-8 text-xs tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[var(--muted)]">Quiet end</span>
            <Input
              type="time"
              value={preferences.reminders?.quietHours?.end ?? '07:00'}
              onChange={(e) =>
                void updatePref({
                  reminders: {
                    ...(preferences.reminders ?? {
                      enabled: true,
                      eventLeadMinutes: 15,
                      deadlineLeadHours: 24,
                      browserNotifications: false,
                      quietHours: { start: '22:00', end: '07:00' },
                    }),
                    quietHours: {
                      start: preferences.reminders?.quietHours?.start ?? '22:00',
                      end: e.target.value,
                    },
                  },
                })
              }
              className="h-8 text-xs tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span className="text-[var(--muted)]">
            Browser notification permission:{' '}
            <strong className="text-[var(--ink-strong)]">
              {typeof Notification === 'undefined' ? 'unsupported' : Notification.permission}
            </strong>
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              if (typeof Notification === 'undefined') {
                pushToast({ message: 'Browser notifications are not supported on this device.', tone: 'warning' });
                return;
              }
              const perm = await Notification.requestPermission();
              await updatePref({
                reminders: {
                  ...(preferences.reminders ?? {
                    enabled: true,
                    eventLeadMinutes: 15,
                    deadlineLeadHours: 24,
                    browserNotifications: false,
                    quietHours: { start: '22:00', end: '07:00' },
                  }),
                  browserNotifications: perm === 'granted',
                },
              });
              pushToast({
                message:
                  perm === 'granted'
                    ? 'Active-tab notifications enabled'
                    : 'Notifications remain in-app only',
              });
            }}
          >
            Enable browser alerts
          </Button>
        </div>
      </section>

      {/* Optional Cloud Sync (Supabase) */}
      <section className="tempo-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
              <Cloud className="h-4 w-4 text-[var(--accent-strong)]" />
              Optional Cloud Sync (Supabase)
            </h2>
            <p className="text-xs text-[var(--muted)]">
              IndexedDB always stays primary. Configure your own Supabase project to sync across devices—or leave disabled for 100% local-only mode. See SYNC_SETUP.md for SQL & RLS setup.
            </p>
          </div>
          <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-strong)]">
            {preferences.cloudSync?.enabled ? 'Cloud configured' : 'Local-only mode'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-[var(--muted)]">Supabase Project URL</span>
            <Input
              value={cloudUrl}
              onChange={(e) => setCloudUrl(e.target.value)}
              placeholder="https://your-project.supabase.co"
              className="h-8 text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[var(--muted)]">Anon / Publishable Key (never service-role!)</span>
            <Input
              type="password"
              value={cloudKey}
              onChange={(e) => setCloudKey(e.target.value)}
              placeholder="eyJ..."
              className="h-8 text-xs"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--muted)] tabular-nums">
            Pending outbox: <strong className="text-[var(--ink-strong)]">{pendingOutboxCount}</strong>
            {preferences.cloudSync?.lastSyncedAt && (
              <> · Last sync: {new Date(preferences.cloudSync.lastSyncedAt).toLocaleString()}</>
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            {preferences.cloudSync?.enabled && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void updatePref({
                    cloudSync: { enabled: false },
                  })
                }
              >
                Disconnect (stay local)
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={!cloudUrl.trim() || !cloudKey.trim()}
              onClick={async () => {
                await updatePref({
                  cloudSync: {
                    enabled: true,
                    supabaseUrl: cloudUrl.trim(),
                    supabaseAnonKey: cloudKey.trim(),
                    lastSyncedAt: preferences.cloudSync?.lastSyncedAt,
                  },
                });
                pushToast({
                  message: 'Saved Supabase sync settings locally',
                  description: 'Keys are excluded from JSON backups.',
                  tone: 'success',
                });
              }}
            >
              Save config
            </Button>
          </div>
        </div>

        {openConflicts.length > 0 && (
          <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--warning)]/45 bg-[var(--warning-soft)] p-3 text-xs">
            <p className="font-semibold text-[var(--ink-strong)] flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" />
              {openConflicts.length} sync conflict{openConflicts.length === 1 ? '' : 's'} need review
            </p>
            {openConflicts.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-[var(--surface)] px-2.5 py-1.5"
              >
                <span className="truncate">
                  {c.entityType} · {c.title}
                </span>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" className="h-6 text-[11px]" onClick={() => void resolveSyncConflict(c.id, 'local')}>
                    Keep local
                  </Button>
                  <Button size="sm" variant="soft" className="h-6 text-[11px]" onClick={() => void resolveSyncConflict(c.id, 'remote')}>
                    Use remote
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Local Data, Backup, ICS & Sample Data */}
      <section className="tempo-card p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-[var(--accent-strong)]" />
          Data, Backup & Calendar Portability
        </h2>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3.5 text-xs text-[var(--ink)]">
          <strong>Local-first storage notice:</strong> Tempo stores all data locally in your browser’s IndexedDB so it works offline with zero account required. Clearing browser site storage will remove local data—export a JSON backup regularly to keep a safe copy.
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" onClick={() => void handleExportJson()}>
            <Download className="h-3.5 w-3.5" />
            Export JSON Backup
          </Button>
          <Button variant="outline" size="sm" onClick={() => jsonInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            Restore JSON
          </Button>
          <input
            ref={jsonInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportJson(f);
              e.target.value = '';
            }}
          />

          <Button variant="secondary" size="sm" onClick={() => void handleExportIcs()}>
            <Download className="h-3.5 w-3.5" />
            Export .ICS
          </Button>
          <Button variant="outline" size="sm" onClick={() => icsInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            Import .ICS
          </Button>
          <input
            ref={icsInputRef}
            type="file"
            accept="text/calendar,.ics"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportIcs(f);
              e.target.value = '';
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border)]">
          <Button
            variant="soft"
            size="sm"
            onClick={async () => {
              await loadSampleStudentData(new Date());
              pushToast({ message: 'Sample student week loaded', tone: 'success' });
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Load sample week
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await removeSampleData();
              pushToast({ message: 'Removed sample records' });
            }}
          >
            Remove sample data
          </Button>
          <Button
            variant="danger"
            size="sm"
            className="ml-auto"
            onClick={async () => {
              if (!window.confirm('Permanently delete all local Tempo data? Export a backup first!')) {
                return;
              }
              await db.transaction(
                'rw',
                [
                  db.activities,
                  db.scheduledSessions,
                  db.projects,
                  db.milestones,
                  db.recurrenceRules,
                  db.dailyReflections,
                  db.focusSessions,
                ],
                async () => {
                  await Promise.all([
                    db.activities.clear(),
                    db.scheduledSessions.clear(),
                    db.projects.clear(),
                    db.milestones.clear(),
                    db.recurrenceRules.clear(),
                    db.dailyReflections.clear(),
                    db.focusSessions.clear(),
                  ]);
                },
              );
              await db.userPreferences.put(buildDefaultPreferences());
              pushToast({ message: 'Workspace cleared' });
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset workspace
          </Button>
        </div>
      </section>

      <ThemeStudioModal
        open={studioOpen}
        initialTheme={editingTheme}
        onClose={() => {
          setStudioOpen(false);
          setEditingTheme(null);
        }}
        onSave={(theme) => void handleSaveCustomTheme(theme)}
      />
    </div>
  );
}
