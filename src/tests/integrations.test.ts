import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/services/database/db';
import {
  extractDeadlinesFromEmail,
  extractDeadlinesFromRawText,
} from '@/services/integrations/emailDeadlineParser';
import { classifyIcsEvent } from '@/services/integrations/icsConnector';
import { parseGmailMessagePayload } from '@/services/integrations/gmailConnector';
import {
  approveIncomingDeadline,
  dismissIncomingDeadline,
  upsertDetectedItems,
} from '@/services/integrations/syncEngine';
import type { ExternalConnection } from '@/types/domain';

// Fixed Wednesday reference date: 2026-03-18 10:00 local
const REF_DATE = new Date(2026, 2, 18, 10, 0, 0, 0);

describe('integrations: email parser, ICS classifier, Gmail payload & sync engine', () => {
  beforeEach(async () => {
    await Promise.all([
      db.activities.clear(),
      db.scheduledSessions.clear(),
      db.externalConnections.clear(),
      db.incomingDeadlines.clear(),
    ]);
  });

  it('extracts high-confidence deadline from a Canvas/Gradescope email notification', () => {
    const items = extractDeadlinesFromEmail({
      id: 'msg_1',
      subject: '[CS 301] Assignment 4: Graph Algorithms',
      from: 'notifications@instructure.com',
      body: 'Reminder: Your submission for Assignment 4 is due Friday at 11:59 PM. Please upload a PDF to Canvas.',
      receivedDate: REF_DATE,
      externalUrl: 'https://mail.google.com/mail/u/0/#all/msg_1',
    });
    expect(items.length).toBeGreaterThanOrEqual(1);
    expect(items[0]!.courseName).toBe('CS 301');
    expect(items[0]!.confidence).toBe('high');
    expect(items[0]!.deadlineHasTime).toBe(true);
    expect(items[0]!.externalUrl).toContain('msg_1');
  });

  it('extracts multiple deadlines from a pasted syllabus snippet', () => {
    const raw = `
[CS 301] Problem Set 4 is due Friday at 11:59 PM
Midterm Exam - Next Wednesday at 2:00 PM
Submit Research Paper outline by April 2
`;
    const items = extractDeadlinesFromRawText(raw, REF_DATE);
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(items.every((i) => i.kind === 'deadline')).toBe(true);
    expect(items.some((i) => i.courseName === 'CS 301')).toBe(true);
  });

  it('rejects generic promotional newsletters with no deadline intent', () => {
    const items = extractDeadlinesFromEmail({
      id: 'promo_1',
      subject: 'Your weekly tech digest',
      from: 'news@example.com',
      body: 'Check out our favorite articles from March 20. Click here to unsubscribe or manage preferences.',
      receivedDate: REF_DATE,
    });
    expect(items).toHaveLength(0);
  });

  it('classifies Canvas assignment ICS events as deadlines and lectures as timed events', () => {
    const assignment = classifyIcsEvent(
      {
        uid: 'event-assignment-4210',
        summary: 'Lab Report 3 [PHYS 102]',
        start: new Date(2026, 2, 20, 23, 59, 0),
        end: new Date(2026, 2, 20, 23, 59, 0),
        isAllDay: false,
      },
      'canvas_ics',
    );
    expect(assignment.kind).toBe('deadline');
    expect(assignment.title).toBe('Lab Report 3');
    expect(assignment.courseName).toBe('PHYS 102');
    expect(assignment.confidence).toBe('high');

    const lecture = classifyIcsEvent(
      {
        uid: 'event-calendar-event-991',
        summary: 'Office Hours [PHYS 102]',
        start: new Date(2026, 2, 21, 14, 0, 0),
        end: new Date(2026, 2, 21, 15, 0, 0),
        isAllDay: false,
      },
      'canvas_ics',
    );
    expect(lecture.kind).toBe('event');
    expect(lecture.courseName).toBe('PHYS 102');
    expect(lecture.startTime).toBeDefined();
  });

  it('decodes base64url Gmail message payloads safely', () => {
    const text = 'Final paper is due Monday at 5 PM.';
    const encoded = btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const parsed = parseGmailMessagePayload({
      id: 'gm_123',
      internalDate: String(REF_DATE.getTime()),
      payload: {
        headers: [
          { name: 'Subject', value: '[HIST 210] Paper Reminder' },
          { name: 'From', value: 'prof@university.edu' },
        ],
        mimeType: 'text/plain',
        body: { data: encoded },
      },
    });
    expect(parsed.subject).toBe('[HIST 210] Paper Reminder');
    expect(parsed.body).toBe(text);
    expect(parsed.externalUrl).toBe('https://mail.google.com/mail/u/0/#all/gm_123');
  });

  it('deduplicates and updates synced deadlines in place without creating duplicates', async () => {
    const now = new Date().toISOString();
    const conn: ExternalConnection = {
      id: 'conn_canvas_1',
      provider: 'canvas_ics',
      name: 'Canvas LMS',
      enabled: true,
      spaceId: 'space_academic',
      autoImportDeadlines: true,
      syncIntervalMinutes: 60,
      config: {},
      createdAt: now,
      updatedAt: now,
    };
    await db.externalConnections.put(conn);

    // First sync imports 1 deadline
    const first = await upsertDetectedItems(conn, [
      {
        externalId: 'assign_77',
        title: 'Homework 5',
        courseName: 'CS 301',
        kind: 'deadline',
        deadline: '2026-03-27',
        deadlineHasTime: false,
        confidence: 'high',
      },
    ]);
    expect(first.importedCount).toBe(1);
    expect(await db.activities.count()).toBe(1);

    // Second sync updates due date — MUST update existing Activity, NOT duplicate!
    const second = await upsertDetectedItems(conn, [
      {
        externalId: 'assign_77',
        title: 'Homework 5 (Extended)',
        courseName: 'CS 301',
        kind: 'deadline',
        deadline: '2026-03-29',
        deadlineHasTime: false,
        confidence: 'high',
      },
    ]);
    expect(second.importedCount).toBe(0);
    expect(second.updatedCount).toBe(1);
    expect(await db.activities.count()).toBe(1);

    const only = (await db.activities.toArray())[0]!;
    expect(only.title).toBe('Homework 5 (Extended)');
    expect(only.deadline).toBe('2026-03-29');
    expect(only.externalSource?.courseName).toBe('CS 301');
  });

  it('supports pending review approve/dismiss workflow and never resurrects dismissed items', async () => {
    const now = new Date().toISOString();
    const conn: ExternalConnection = {
      id: 'conn_gmail_1',
      provider: 'gmail',
      name: 'Gmail',
      enabled: true,
      autoImportDeadlines: false,
      syncIntervalMinutes: 60,
      config: {},
      createdAt: now,
      updatedAt: now,
    };
    await db.externalConnections.put(conn);

    await upsertDetectedItems(conn, [
      {
        externalId: 'em_keep',
        title: 'Submit Thesis Draft',
        kind: 'deadline',
        deadline: '2026-04-10',
        deadlineHasTime: false,
        confidence: 'high',
      },
      {
        externalId: 'em_skip',
        title: 'Optional Webinar RSVP',
        kind: 'deadline',
        deadline: '2026-04-11',
        deadlineHasTime: false,
        confidence: 'medium',
      },
    ]);

    expect(await db.incomingDeadlines.count()).toBe(2);
    expect(await db.activities.count()).toBe(0);

    const rows = await db.incomingDeadlines.toArray();
    const keepRow = rows.find((r) => r.externalId === 'em_keep')!;
    const skipRow = rows.find((r) => r.externalId === 'em_skip')!;

    await approveIncomingDeadline(keepRow.id);
    await dismissIncomingDeadline(skipRow.id);

    expect(await db.activities.count()).toBe(1);
    expect((await db.activities.toArray())[0]!.title).toBe('Submit Thesis Draft');

    // Re-syncing MUST NOT re-queue dismissed item
    const resync = await upsertDetectedItems(conn, [
      {
        externalId: 'em_skip',
        title: 'Optional Webinar RSVP',
        kind: 'deadline',
        deadline: '2026-04-11',
        deadlineHasTime: false,
        confidence: 'medium',
      },
    ]);
    expect(resync.queuedCount).toBe(0);
    expect(resync.importedCount).toBe(0);
    expect(await db.activities.count()).toBe(1);
  });
});
