import { addHours, parseISO } from 'date-fns';
import { db } from '@/services/database/db';
import { createId, getDeviceTimeZone } from '@/lib/utils';
import type { Activity, ScheduledSession } from '@/types/domain';

function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function unescapeIcsText(val: string): string {
  return val
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function parseIcsDate(value: string): { date: Date; isAllDay: boolean } | null {
  const clean = value.trim();
  // YYYYMMDD (all-day)
  if (/^\d{8}$/.test(clean)) {
    const y = parseInt(clean.slice(0, 4), 10);
    const m = parseInt(clean.slice(4, 6), 10) - 1;
    const d = parseInt(clean.slice(6, 8), 10);
    return { date: new Date(y, m, d, 0, 0, 0), isAllDay: true };
  }
  // YYYYMMDDTHHMMSS(Z)? or YYYYMMDDTHHMM(Z)?
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (m) {
    const y = parseInt(m[1]!, 10);
    const mo = parseInt(m[2]!, 10) - 1;
    const d = parseInt(m[3]!, 10);
    const h = parseInt(m[4]!, 10);
    const mi = parseInt(m[5]!, 10);
    const s = m[6] ? parseInt(m[6], 10) : 0;
    const date = m[7] === 'Z' ? new Date(Date.UTC(y, mo, d, h, mi, s)) : new Date(y, mo, d, h, mi, s);
    return { date, isAllDay: false };
  }
  return null;
}

export function serializeToIcs(
  activities: Activity[],
  sessions: ScheduledSession[],
): string {
  const actMap = new Map(activities.map((a) => [a.id, a]));
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tempo//Life at your own pace//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const s of sessions) {
    const act = actMap.get(s.activityId);
    if (!act) continue;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${s.id}@tempo.local`);
    lines.push(`DTSTAMP:${toIcsUtc(new Date())}`);
    lines.push(`DTSTART:${toIcsUtc(parseISO(s.startTime))}`);
    lines.push(`DTEND:${toIcsUtc(parseISO(s.endTime))}`);
    lines.push(`SUMMARY:${escapeIcsText(act.title)}`);
    if (act.description) lines.push(`DESCRIPTION:${escapeIcsText(act.description)}`);
    if (act.location) lines.push(`LOCATION:${escapeIcsText(act.location)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export async function exportCalendarToIcs(): Promise<string> {
  const [activities, sessions] = await Promise.all([
    db.activities.toArray(),
    db.scheduledSessions.toArray(),
  ]);
  return serializeToIcs(activities, sessions);
}

export interface ParsedIcsEvent {
  uid: string;
  summary: string;
  description?: string;
  location?: string;
  url?: string;
  categories?: string[];
  status?: string;
  rrule?: string;
  isTodo?: boolean;
  start: Date;
  end: Date;
  isAllDay: boolean;
}

export function parseIcsText(icsContent: string): ParsedIcsEvent[] {
  // Unfold continuation lines per RFC 5545
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);
  const events: ParsedIcsEvent[] = [];
  let current: Partial<ParsedIcsEvent> | null = null;
  let componentType: 'VEVENT' | 'VTODO' | null = null;
  let nestedDepth = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed === 'BEGIN:VEVENT' || trimmed === 'BEGIN:VTODO') {
      current = { isTodo: trimmed === 'BEGIN:VTODO' };
      componentType = trimmed === 'BEGIN:VTODO' ? 'VTODO' : 'VEVENT';
      nestedDepth = 0;
      continue;
    }

    if (trimmed === 'END:VEVENT' || trimmed === 'END:VTODO') {
      if (current?.summary && current.start) {
        events.push({
          uid: current.uid ?? createId('ics'),
          summary: current.summary,
          description: current.description,
          location: current.location,
          url: current.url,
          categories: current.categories,
          status: current.status,
          rrule: current.rrule,
          isTodo: current.isTodo,
          start: current.start,
          end: current.end ?? (current.isTodo ? current.start : addHours(current.start, 1)),
          isAllDay: Boolean(current.isAllDay),
        });
      }
      current = null;
      componentType = null;
      nestedDepth = 0;
      continue;
    }

    if (!current || !componentType) continue;

    // Ignore nested sub-components (e.g., BEGIN:VALARM ... END:VALARM) so their fields
    // never overwrite parent VEVENT/VTODO SUMMARY, DESCRIPTION, or dates.
    if (trimmed.startsWith('BEGIN:')) {
      nestedDepth += 1;
      continue;
    }
    if (trimmed.startsWith('END:')) {
      nestedDepth = Math.max(0, nestedDepth - 1);
      continue;
    }
    if (nestedDepth > 0) continue;

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const rawKey = trimmed.slice(0, colonIdx);
    const key = rawKey.split(';')[0]?.toUpperCase();
    const val = trimmed.slice(colonIdx + 1);

    if (key === 'UID') current.uid = val;
    else if (key === 'SUMMARY') current.summary = unescapeIcsText(val);
    else if (key === 'DESCRIPTION') current.description = unescapeIcsText(val);
    else if (key === 'LOCATION') current.location = unescapeIcsText(val);
    else if (key === 'URL') current.url = val.trim();
    else if (key === 'STATUS') current.status = val.trim().toUpperCase();
    else if (key === 'RRULE') current.rrule = val.trim();
    else if (key === 'CATEGORIES') {
      current.categories = val
        .split(',')
        .map((c) => unescapeIcsText(c).trim())
        .filter(Boolean);
    } else if (key === 'DUE') {
      const parsed = parseIcsDate(val);
      if (parsed) {
        current.start = parsed.date;
        current.end = parsed.date;
        current.isAllDay = parsed.isAllDay;
      }
    } else if (key === 'DTSTART') {
      const parsed = parseIcsDate(val);
      if (parsed && (!current.isTodo || !current.start)) {
        current.start = parsed.date;
        current.isAllDay = parsed.isAllDay;
      }
    } else if (key === 'DTEND') {
      const parsed = parseIcsDate(val);
      if (parsed) current.end = parsed.date;
    }
  }

  return events;
}

export async function importIcsIntoTempo(icsContent: string): Promise<number> {
  const events = parseIcsText(icsContent);
  if (events.length === 0) return 0;

  const now = new Date().toISOString();
  const tz = getDeviceTimeZone();
  const newActivities: Activity[] = [];
  const newSessions: ScheduledSession[] = [];

  for (const ev of events) {
    const actId = createId('act');
    const durationMin = Math.max(15, Math.round((ev.end.getTime() - ev.start.getTime()) / 60000));
    newActivities.push({
      id: actId,
      title: ev.summary,
      description: ev.description,
      location: ev.location,
      type: 'event',
      status: 'todo',
      schedulingType: 'fixed',
      priority: 'none',
      estimatedDuration: durationMin,
      actualDuration: 0,
      isAllDay: ev.isAllDay,
      blocksAvailability: true,
      subtasks: [],
      createdAt: now,
      updatedAt: now,
    });
    newSessions.push({
      id: createId('sess'),
      activityId: actId,
      startTime: ev.start.toISOString(),
      endTime: ev.end.toISOString(),
      timeZone: tz,
      status: 'scheduled',
      isFixed: true,
      blocksAvailability: true,
      isAllDay: ev.isAllDay,
      createdAt: now,
      updatedAt: now,
    });
  }

  await db.transaction('rw', db.activities, db.scheduledSessions, async () => {
    await db.activities.bulkPut(newActivities);
    await db.scheduledSessions.bulkPut(newSessions);
  });

  return events.length;
}
