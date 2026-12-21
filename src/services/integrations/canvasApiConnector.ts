import type { ExternalConnection } from '@/types/domain';
import { fetchExternalResource } from './proxyFetch';
import type { DetectedExternalItem } from './types';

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

  const coursesRes = await fetchExternalResource(
    `${base}/api/v1/courses?enrollment_state=active&per_page=50`,
    { headers, customProxyUrl },
  );
  if (!coursesRes.ok) {
    throw new Error(`Canvas courses request failed (HTTP ${coursesRes.status}).`);
  }

  const courses = (JSON.parse(coursesRes.body) as CanvasCourse[]).filter((c) => c && c.id);
  const items: DetectedExternalItem[] = [];
  const seenIds = new Set<string>();

  for (const course of courses) {
    const courseLabel = course.course_code || course.name || `Course ${course.id}`;
    try {
      const assignRes = await fetchExternalResource(
        `${base}/api/v1/courses/${course.id}/assignments?bucket=upcoming&per_page=50`,
        { headers, customProxyUrl },
      );
      if (!assignRes.ok) continue;
      const assignments = JSON.parse(assignRes.body) as CanvasAssignment[];
      for (const a of assignments) {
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

  // Also grab upcoming calendar events from Canvas
  try {
    const upRes = await fetchExternalResource(`${base}/api/v1/users/self/upcoming_events`, {
      headers,
      customProxyUrl,
    });
    if (upRes.ok) {
      const events = JSON.parse(upRes.body) as CanvasUpcomingEvent[];
      for (const ev of events) {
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
    }
  } catch {
    // Non-fatal
  }

  return items;
}
