import * as chrono from 'chrono-node';
import { toDateKey } from '@/lib/utils';
import type { DetectedExternalItem } from './types';

const STRONG_DEADLINE_RE =
  /\b(due\s*(?:on|by|date|at|:)?|deadline(?:\s*:)?|submit\s+(?:by|before|your|the)?|turn\s+in|hand\s+in|closes\s+(?:on|at)|last\s+day\s+to\s+(?:submit|register|drop|apply)|expires\s+(?:on|at)|payment\s+due|rsvp\s+by|applications?\s+close)\b/i;

const ACADEMIC_TASK_RE =
  /\b(assignment|homework|hw\s*#?\d*|problem\s*set|pset|quiz|exam|midterm|final|lab\s*(?:report|\d+)?|essay|paper|research|thesis|project|milestone|checkpoint|presentation|slides|gradescope|canvas|blackboard|moodle|coursera|scholarships?|application|tuition|invoice|bill)\b/i;

const UNSUBSCRIBE_NOISE_RE = /\b(unsubscribe|view in browser|manage preferences|privacy policy|all rights reserved)\b/i;

const SUBJECT_PREFIX_RE = /^(?:(?:re|fwd|fw)\s*:\s*)+/i;
const LEADING_TAG_RE = /^\[([^\]]{2,35})\]\s*/;

function cleanSubject(subject: string): { title: string; tag?: string } {
  let s = subject.trim().replace(SUBJECT_PREFIX_RE, '').trim();
  let tag: string | undefined;
  const tagMatch = s.match(LEADING_TAG_RE);
  if (tagMatch && tagMatch[1]) {
    tag = tagMatch[1].trim();
    s = s.slice(tagMatch[0].length).trim();
  }
  s = s
    .replace(/\b(?:reminder|action required|urgent|important)\s*[:\-–—]\s*/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { title: s || subject.trim(), tag };
}

function stableHash(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

function extractLineTitle(line: string, matchedDateText: string): string {
  let cleaned = line
    .replace(/^[\s•\-*>\d.)]+/, '')
    .replace(matchedDateText, '')
    .replace(/\b(is\s+due|are\s+due|due\s+(?:on|by|at|date)|deadline\s*(?:is|:)?|submit\s+(?:on|by|before)|before|by|on|at)\s*[:\-–—]?\s*$/i, '')
    .replace(/\s*[:\-–—]+\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (cleaned.length > 90) {
    cleaned = `${cleaned.slice(0, 87).trim()}...`;
  }
  return cleaned || line.trim().slice(0, 80);
}

export interface EmailMessageInput {
  id: string;
  subject: string;
  from?: string;
  body: string;
  receivedDate?: Date;
  externalUrl?: string;
}

/**
 * Extracts deadline items deterministically from a single email message.
 * Filters out generic newsletters/receipts that lack deadline cues.
 */
export function extractDeadlinesFromEmail(input: EmailMessageInput): DetectedExternalItem[] {
  const referenceDate = input.receivedDate ?? new Date();
  const { title: baseTitle, tag } = cleanSubject(input.subject || 'Untitled email');
  const combined = `${input.subject}\n${input.body}`.trim();
  if (!combined) return [];

  const hasStrongCue = STRONG_DEADLINE_RE.test(combined);
  const hasAcademicCue = ACADEMIC_TASK_RE.test(combined);
  const isNewsletter = UNSUBSCRIBE_NOISE_RE.test(input.body);

  // Skip generic newsletters unless they explicitly mention a strong deadline or academic cue
  if (isNewsletter && !hasStrongCue && !hasAcademicCue) return [];
  if (!hasStrongCue && !hasAcademicCue) return [];

  const sentences = input.body
    .replace(/\r/g, '')
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6 && s.length <= 400);

  const candidates: string[] = [];
  if (input.subject.trim()) candidates.push(input.subject.trim());
  for (const s of sentences) {
    if (STRONG_DEADLINE_RE.test(s) || ACADEMIC_TASK_RE.test(s)) {
      candidates.push(s);
    }
  }

  const results: DetectedExternalItem[] = [];
  const seenKeys = new Set<string>();

  for (const line of candidates) {
    const parsed = chrono.parse(line, referenceDate, { forwardDate: true });
    if (parsed.length === 0) continue;

    const first = parsed[0]!;
    const date = first.start.date();
    const hasTime = first.start.isCertain('hour');
    const dateKey = toDateKey(date);
    const dedupeKey = `${dateKey}:${hasTime ? date.getHours() : 'all'}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const lineStrong = STRONG_DEADLINE_RE.test(line);
    const lineAcademic = ACADEMIC_TASK_RE.test(line);
    const confidence: DetectedExternalItem['confidence'] =
      lineStrong && lineAcademic ? 'high' : lineStrong ? 'high' : 'medium';

    const titleFromLine =
      line === input.subject.trim()
        ? cleanSubject(extractLineTitle(line, first.text)).title
        : extractLineTitle(line, first.text);

    // Prefer the richer subject title if line title is too generic (e.g., "It is due")
    const finalTitle =
      titleFromLine.length < 6 || /^(it|this|submission|assignment|reminder|please)\b/i.test(titleFromLine)
        ? baseTitle
        : titleFromLine;

    results.push({
      externalId: `email_${input.id}_${stableHash(`${finalTitle}|${dateKey}`)}`,
      title: finalTitle,
      description: line,
      courseName: tag,
      sender: input.from,
      externalUrl: input.externalUrl,
      kind: 'deadline',
      deadline: hasTime ? date.toISOString() : dateKey,
      deadlineHasTime: hasTime,
      isAllDay: !hasTime,
      confidence,
      matchedSnippet: line,
    });

    if (results.length >= 3) break;
  }

  return results;
}

/**
 * Parses pasted raw text (professor email, Canvas announcement, syllabus list, or `.eml` content)
 * and extracts one or more upcoming deadlines cleanly.
 */
export function extractDeadlinesFromRawText(
  rawText: string,
  referenceDate = new Date(),
): DetectedExternalItem[] {
  const normalized = rawText.replace(/\r/g, '').trim();
  if (!normalized) return [];

  // Check if input looks like an .eml file with Subject:/From: headers
  const subjectMatch = normalized.match(/^Subject:\s*(.+)$/im);
  const fromMatch = normalized.match(/^From:\s*(.+)$/im);
  const emailSubject = subjectMatch?.[1]?.trim();
  const emailFrom = fromMatch?.[1]?.trim();
  const bodyPart = subjectMatch
    ? normalized.split(/\n\n/).slice(1).join('\n\n') || normalized
    : normalized;

  const lines = bodyPart
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 5);

  const items: DetectedExternalItem[] = [];
  const seen = new Set<string>();

  // Scan each line independently to support syllabi with multiple deadlines
  for (const line of lines) {
    const parsed = chrono.parse(line, referenceDate, { forwardDate: true });
    if (parsed.length === 0) continue;

    const first = parsed[0]!;
    const date = first.start.date();
    const hasTime = first.start.isCertain('hour');
    const dateKey = toDateKey(date);
    const hasStrong = STRONG_DEADLINE_RE.test(line);
    const hasAcademic = ACADEMIC_TASK_RE.test(line);
    const isShortListLine = line.length <= 120;

    if (!hasStrong && !hasAcademic && !isShortListLine) continue;

    const rawTitle = extractLineTitle(line, first.text);
    const { title, tag } = cleanSubject(rawTitle);
    const finalTitle =
      title.length < 4 && emailSubject ? cleanSubject(emailSubject).title : title;
    if (!finalTitle || finalTitle.length < 3) continue;

    const sig = `${finalTitle.toLowerCase()}|${dateKey}`;
    if (seen.has(sig)) continue;
    seen.add(sig);

    items.push({
      externalId: `paste_${stableHash(sig)}`,
      title: finalTitle,
      description: line,
      courseName: tag ?? (emailSubject ? cleanSubject(emailSubject).tag : undefined),
      sender: emailFrom,
      kind: 'deadline',
      deadline: hasTime ? date.toISOString() : dateKey,
      deadlineHasTime: hasTime,
      isAllDay: !hasTime,
      confidence: hasStrong && hasAcademic ? 'high' : hasStrong || hasAcademic ? 'medium' : 'low',
      matchedSnippet: line,
    });
  }

  // Fallback: run full email extractor if line-by-line missed cross-line context
  if (items.length === 0 && emailSubject) {
    return extractDeadlinesFromEmail({
      id: stableHash(normalized.slice(0, 200)),
      subject: emailSubject,
      from: emailFrom,
      body: bodyPart,
      receivedDate: referenceDate,
    });
  }

  return items.sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''));
}
