import { parseIcsText, type ParsedIcsEvent } from '@/services/export/icsService';
import { toDateKey } from '@/lib/utils';
import type { ExternalConnection, ExternalProvider } from '@/types/domain';
import { fetchExternalResource } from './proxyFetch';
import type { DetectedExternalItem } from './types';

const DEADLINE_TITLE_RE =
  /\b(assignment|homework|hw\s*#?\d*|problem\s*set|pset|quiz|exam|midterm|final|lab\b|essay|paper|report|submit|submission|due\b|deadline|deliverable|milestone|project\s+\d+|checkpoint|worksheet|reflection\s+\d+)\b/i;

const BRACKET_COURSE_RE = /\s*\[([^\]]{2,40})\]\s*$/;

function extractCourseTag(summary: string): { title: string; courseName?: string } {
  const match = summary.match(BRACKET_COURSE_RE);
  if (match && match[1]) {
    const title = summary.slice(0, match.index).trim() || summary.trim();
    return { title, courseName: match[1].trim() };
  }
  return { title: summary.trim() };
}

/**
 * Classifies a parsed ICS event into either a Tempo `deadline` (flag marker)
 * or a timed `event` (calendar block), extracting Canvas/course tags cleanly.
 */
export function classifyIcsEvent(
  ev: ParsedIcsEvent,
  provider: ExternalProvider,
): DetectedExternalItem {
  const { title, courseName } = extractCourseTag(ev.summary);
  const uidLower = ev.uid.toLowerCase();
  const durationMs = Math.max(0, ev.end.getTime() - ev.start.getTime());

  const isCanvasAssignment =
    uidLower.includes('assignment') || uidLower.includes('event-assignment-');
  const isZeroDuration = durationMs <= 60_000;
  const looksLikeDeadline =
    isCanvasAssignment ||
    (provider === 'canvas_ics' && (isZeroDuration || ev.isAllDay || DEADLINE_TITLE_RE.test(ev.summary))) ||
    (isZeroDuration && DEADLINE_TITLE_RE.test(ev.summary)) ||
    DEADLINE_TITLE_RE.test(title);

  if (looksLikeDeadline) {
    const hasTime = !ev.isAllDay;
    return {
      externalId: ev.uid,
      title,
      description: ev.description,
      courseName: courseName ?? ev.categories?.[0],
      externalUrl: ev.url,
      kind: 'deadline',
      deadline: hasTime ? ev.start.toISOString() : toDateKey(ev.start),
      deadlineHasTime: hasTime,
      isAllDay: ev.isAllDay,
      confidence: isCanvasAssignment || provider === 'canvas_ics' ? 'high' : 'medium',
      matchedSnippet: ev.summary,
    };
  }

  return {
    externalId: ev.uid,
    title,
    description: ev.description,
    courseName: courseName ?? ev.categories?.[0],
    externalUrl: ev.url,
    kind: 'event',
    startTime: ev.start.toISOString(),
    endTime: ev.end.toISOString(),
    isAllDay: ev.isAllDay,
    confidence: 'high',
    matchedSnippet: ev.summary,
  };
}

export async function fetchIcsConnectionItems(
  connection: ExternalConnection,
): Promise<DetectedExternalItem[]> {
  const feedUrl = connection.config.feedUrl?.trim();
  if (!feedUrl) {
    throw new Error('No ICS feed URL configured for this connection.');
  }

  const res = await fetchExternalResource(feedUrl, {
    headers: { Accept: 'text/calendar, text/plain, */*' },
    customProxyUrl: connection.config.customProxyUrl,
  });

  if (!res.ok) {
    throw new Error(`Calendar feed returned HTTP ${res.status}. Check that the feed URL is valid.`);
  }
  if (!res.body.includes('BEGIN:VCALENDAR')) {
    throw new Error(
      'The URL did not return a valid .ics calendar feed (missing BEGIN:VCALENDAR).',
    );
  }

  const parsed = parseIcsText(res.body);
  return parsed.map((ev) => classifyIcsEvent(ev, connection.provider));
}
