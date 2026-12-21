import { addDays, subDays } from 'date-fns';
import { toDateKey } from '@/lib/utils';
import type { ExternalConnection } from '@/types/domain';
import { fetchExternalResource } from './proxyFetch';
import type { DetectedExternalItem } from './types';

function parseNextLink(linkHeader?: string): string | undefined {
  if (!linkHeader) return undefined;
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/i);
    if (match && match[1]) return match[1].trim();
  }
  return undefined;
}

async function fetchAllCanvasPages<T>(
  initialUrl: string,
  headers: Record<string, string>,
  customProxyUrl?: string,
  maxPages = 8,
): Promise<{ items: T[]; ok: boolean; status: number }> {
  const all: T[] = [];
  let url: string | undefined = initialUrl;
  let pages = 0;
  let lastStatus = 200;

  while (url && pages < maxPages) {
    const res = await fetchExternalResource(url, { headers, customProxyUrl });
    lastStatus = res.status;
    if (!res.ok) {
      return { items: all, ok: pages > 0, status: res.status };
    }
    const pageData = JSON.parse(res.body) as T[];
    if (Array.isArray(pageData)) all.push(...pageData);
    url = parseNextLink(res.link);
    pages += 1;
  }

  return { items: all, ok: true, status: lastStatus };
}

function normalizeCanvasBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('Canvas school URL is required (e.g., https://school.instructure.com).');
  return trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
}

function stripHtml(html?: string | null): string | undefined {
  if (!html) return undefined;
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text || undefined;
}

export async function testCanvasConnection(
  baseUrl: string,
  token: string,
  customProxyUrl?: string,
): Promise<{ name: string; primaryEmail?: string }> {
  const base = normalizeCanvasBaseUrl(baseUrl);
  const res = await fetchExternalResource(`${base}/api/v1/users/self`, {
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: 'application/json',
    },
    customProxyUrl,
  });

  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? 'Canvas rejected the API token (401 Unauthorized). Check that it has not expired.'
        : `Canvas returned HTTP ${res.status}. Verify your school URL and token.`,
    );
  }

  const user = JSON.parse(res.body) as { name?: string; primary_email?: string; short_name?: string };
  return {
    name: user.name || user.short_name || 'Canvas Student',
    primaryEmail: user.primary_email,
  };
}

interface CanvasCourse {
  id: number;
  name?: string;
  course_code?: string;
}

interface CanvasAssignment {
  id: number;
  name: string;
  description?: string | null;
  due_at?: string | null;
  html_url?: string;
  has_submitted_submissions?: boolean;
}

interface CanvasUpcomingEvent {
  id: string | number;
  title?: string;
  description?: string | null;
  start_at?: string | null;
  end_at?: string | null;
  all_day?: boolean;
  html_url?: string;
  context_name?: string;
  type?: string;
}

export async function fetchCanvasApiItems(
  connection: ExternalConnection,
): Promise<DetectedExternalItem[]> {
  const baseUrl = connection.config.canvasBaseUrl?.trim();
  const token = connection.config.canvasToken?.trim();
  if (!baseUrl || !token) {
    throw new Error('Canvas URL and personal access token are required.');
  }

  const base = normalizeCanvasBaseUrl(baseUrl);
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };
  const customProxyUrl = connection.config.customProxyUrl;

  const coursesRes = await fetchAllCanvasPages<CanvasCourse>(
    `${base}/api/v1/courses?enrollment_state=active&per_page=100`,
    headers,
    customProxyUrl,
  );
  if (!coursesRes.ok) {
    throw new Error(`Canvas courses request failed (HTTP ${coursesRes.status}).`);
  }

  const courses = coursesRes.items.filter((c) => c && c.id);
  const items: DetectedExternalItem[] = [];
  const seenIds = new Set<string>();

  for (const course of courses) {
    const courseLabel = course.course_code || course.name || `Course ${course.id}`;
    try {
      // Omit `bucket=upcoming` so ALL assignments (including months ahead) are returned!
      const assignRes = await fetchAllCanvasPages<CanvasAssignment>(
        `${base}/api/v1/courses/${course.id}/assignments?per_page=100`,
        headers,
        customProxyUrl,
      );
      if (!assignRes.ok) continue;
      for (const a of assignRes.items) {
        if (!a.due_at) continue;
        const extId = `canvas_assignment_${a.id}`;
        seenIds.add(extId);
        items.push({
          externalId: extId,
          title: a.name,
          description: stripHtml(a.description),
          courseName: courseLabel,
          externalUrl: a.html_url,
          kind: 'deadline',
          deadline: a.due_at,
          deadlineHasTime: true,
          confidence: 'high',
          matchedSnippet: `${courseLabel} · ${a.name}`,
        });
      }
    } catch {
      // Skip restricted course assignment feeds without aborting remaining courses
    }
  }

  // Also grab full-term calendar events across [today - 30d, today + 366d]
  const now = new Date();
  const startDateParam = toDateKey(subDays(now, 30));
  const endDateParam = toDateKey(addDays(now, 366));
  const contextQuery = courses.map((c) => `context_codes[]=course_${c.id}`).join('&');

  const eventUrls = [
    `${base}/api/v1/calendar_events?start_date=${startDateParam}&end_date=${endDateParam}&per_page=100${contextQuery ? `&${contextQuery}` : ''}`,
    `${base}/api/v1/users/self/upcoming_events`,
  ];

  for (const evUrl of eventUrls) {
    try {
      const upRes = await fetchAllCanvasPages<CanvasUpcomingEvent>(
        evUrl,
        headers,
        customProxyUrl,
      );
      if (!upRes.ok) continue;
      for (const ev of upRes.items) {
        if (!ev.title || !ev.start_at) continue;
        const extId =
          ev.type === 'assignment'
            ? `canvas_assignment_${String(ev.id).replace(/^assignment_/, '')}`
            : `canvas_event_${ev.id}`;
        if (seenIds.has(extId)) continue;
        seenIds.add(extId);

        if (ev.type === 'assignment') {
          items.push({
            externalId: extId,
            title: ev.title,
            description: stripHtml(ev.description),
            courseName: ev.context_name,
            externalUrl: ev.html_url,
            kind: 'deadline',
            deadline: ev.start_at,
            deadlineHasTime: !ev.all_day,
            isAllDay: Boolean(ev.all_day),
            confidence: 'high',
            matchedSnippet: ev.title,
          });
        } else {
          items.push({
            externalId: extId,
            title: ev.title,
            description: stripHtml(ev.description),
            courseName: ev.context_name,
            externalUrl: ev.html_url,
            kind: 'event',
            startTime: ev.start_at,
            endTime: ev.end_at || ev.start_at,
            isAllDay: Boolean(ev.all_day),
            confidence: 'high',
            matchedSnippet: ev.title,
          });
        }
      }
    } catch {
      // Non-fatal
    }
  }

  return items;
}
