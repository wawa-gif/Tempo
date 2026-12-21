import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, parseISO, isValid } from 'date-fns';
import type { TimeFormatMode } from '@/types/domain';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function createId(prefix = 'id'): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${random}`;
}

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function fromDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0);
}

export function parseTimeHHMM(hhmm: string): { hours: number; minutes: number } {
  const [h, m] = hhmm.split(':').map(Number);
  return {
    hours: Math.max(0, Math.min(23, Number.isFinite(h) ? (h as number) : 0)),
    minutes: Math.max(0, Math.min(59, Number.isFinite(m) ? (m as number) : 0)),
  };
}

export function toMinutesFromMidnight(hhmm: string): number {
  const { hours, minutes } = parseTimeHHMM(hhmm);
  return hours * 60 + minutes;
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function setTimeOnDate(baseDate: Date, hhmm: string): Date {
  const { hours, minutes } = parseTimeHHMM(hhmm);
  const next = new Date(baseDate);
  next.setHours(hours, minutes, 0, 0);
  return next;
}

export function formatClockTime(date: Date, timeFormat: TimeFormatMode = '12h'): string {
  return format(date, timeFormat === '24h' ? 'HH:mm' : 'h:mm a');
}

export function formatDuration(minutes?: number): string {
  if (!minutes || minutes <= 0) return '0m';
  const rounded = Math.round(minutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatDurationCompact(minutes?: number): string {
  if (!minutes || minutes <= 0) return '0m';
  const hours = minutes / 60;
  if (minutes >= 60 && minutes % 30 === 0) {
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
  }
  return formatDuration(minutes);
}

export function formatDeadlineDisplay(
  deadline?: string,
  hasTime?: boolean,
  timeFormat: TimeFormatMode = '12h',
): string {
  if (!deadline) return '';
  if (!hasTime && /^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    return format(fromDateKey(deadline), 'EEE, MMM d');
  }
  const parsed = parseISO(deadline);
  if (!isValid(parsed)) return deadline;
  return hasTime
    ? format(parsed, timeFormat === '24h' ? 'EEE, MMM d · HH:mm' : 'EEE, MMM d · h:mm a')
    : format(parsed, 'EEE, MMM d');
}

export function getDeadlineDate(deadline?: string, hasTime?: boolean): Date | null {
  if (!deadline) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    const d = fromDateKey(deadline);
    if (!hasTime) d.setHours(23, 59, 0, 0);
    return d;
  }
  const parsed = parseISO(deadline);
  return isValid(parsed) ? parsed : null;
}

export function getDeviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return 'Quiet night';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'Winding down';
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function roundToQuarterHour(minutes: number): number {
  return Math.round(minutes / 15) * 15;
}

export function safeHexColor(color?: string, fallback = '#728e6b'): string {
  if (!color) return fallback;
  return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : fallback;
}
