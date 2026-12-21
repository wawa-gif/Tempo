import type { ExternalProvider } from '@/types/domain';

export interface DetectedExternalItem {
  externalId: string;
  title: string;
  description?: string;
  courseName?: string;
  sender?: string;
  externalUrl?: string;
  kind: 'deadline' | 'event';
  /** ISO string (if deadlineHasTime) or YYYY-MM-DD (if date-only) */
  deadline?: string;
  deadlineHasTime?: boolean;
  startTime?: string;
  endTime?: string;
  isAllDay?: boolean;
  confidence: 'high' | 'medium' | 'low';
  matchedSnippet?: string;
}

export const PROVIDER_META: Record<
  ExternalProvider,
  {
    label: string;
    shortLabel: string;
    color: string;
    openLabel: string;
  }
> = {
  canvas_ics: {
    label: 'Canvas LMS (ICS Feed)',
    shortLabel: 'Canvas',
    color: '#C74B3E',
    openLabel: 'Open in Canvas',
  },
  canvas_api: {
    label: 'Canvas LMS (API)',
    shortLabel: 'Canvas',
    color: '#C74B3E',
    openLabel: 'Open in Canvas',
  },
  gmail: {
    label: 'Gmail',
    shortLabel: 'Gmail',
    color: '#4285F4',
    openLabel: 'Open in Gmail',
  },
  google_calendar: {
    label: 'Google Calendar',
    shortLabel: 'GCal',
    color: '#3B7DD8',
    openLabel: 'Open in Calendar',
  },
  outlook: {
    label: 'Outlook / Office 365',
    shortLabel: 'Outlook',
    color: '#0078D4',
    openLabel: 'Open in Outlook',
  },
  ics_feed: {
    label: 'ICS Calendar Feed',
    shortLabel: 'ICS',
    color: '#5B7C65',
    openLabel: 'Open source',
  },
  email_paste: {
    label: 'Email / Syllabus Scan',
    shortLabel: 'Email',
    color: '#8E6B9E',
    openLabel: 'Open source',
  },
};
