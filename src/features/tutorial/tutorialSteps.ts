import type { CalendarViewMode, NavSection, SchedulingType } from '@/types/domain';

export interface TutorialStep {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  highlights: string[];
  nav: NavSection;
  calendarView?: CalendarViewMode;
  actionKind?: 'sample_week' | 'quick_capture' | 'find_time';
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    eyebrow: 'Step 1 · Philosophy',
    title: 'Welcome to Tempo',
    description:
      'Time is a resource, not a container. Your Today dashboard shows what is up next, your open breathing room, up to 3 linked priorities, and interactive free-time slots.',
    highlights: [
      'Click any open “Plan here” slot on the timeline to schedule gently.',
      'Select up to 3 priorities linked straight to existing activities.',
    ],
    nav: 'today',
    actionKind: 'sample_week',
  },
  {
    id: 'quick-capture',
    eyebrow: 'Step 2 · Effortless Capture',
    title: 'Capture in seconds with Ctrl+K',
    description:
      'Type naturally—Tempo parses dates, times, durations, deadlines, and routines locally with zero paid AI APIs.',
    highlights: [
      '“Study algorithms tomorrow at 2 PM for 2 hours” → Calendar block',
      '“Submit research paper Friday at 11:59 PM” → Deadline flag',
      '“Learn Kotlin” → Saved quietly to Inbox',
    ],
    nav: 'today',
    actionKind: 'quick_capture',
  },
  {
    id: 'inbox',
    eyebrow: 'Step 3 · Unified System',
    title: 'One Activity, many views',
    description:
      'Tasks and events share one record. Leave ideas in Inbox without a date forever, or attach multiple calendar sessions to a single task—renaming or completing stays in sync everywhere.',
    highlights: [
      'Filter by energy level or Life Space when deciding what to do.',
      'Select multiple items for quick bulk organizing.',
    ],
    nav: 'inbox',
  },
  {
    id: 'availability',
    eyebrow: 'Step 4 · Core Differentiator',
    title: 'See your free time first',
    description:
      'Availability Mode flips the calendar around—highlighting open windows calculated from the union of busy intervals, so overlapping events are never double-counted.',
    highlights: [
      'Respects your planning hours, travel buffers, and protected rest.',
      'Use Find Time (F) to discover calm uninterrupted blocks.',
    ],
    nav: 'calendar',
    calendarView: 'availability',
    actionKind: 'find_time',
  },
  {
    id: 'calendar-visuals',
    eyebrow: 'Step 5 · Flexible Scheduling',
    title: 'Every commitment has a visual feel',
    description:
      'Drag flexible blocks freely, resize durations from the bottom edge, collapse quiet sleeping hours, or drop tasks from the Inbox tray directly onto the week grid.',
    highlights: [
      'Fixed blocks ask before moving; flexible blocks move effortlessly.',
      'Deadlines appear as crisp flag markers instead of fake busy time.',
    ],
    nav: 'calendar',
    calendarView: 'week',
  },
  {
    id: 'projects-routines',
    eyebrow: 'Step 6 · Long-Term Pace',
    title: 'Projects, Routines & Focus',
    description:
      'Group tasks into Projects with Kanban boards, milestones, and pacing alerts that compare remaining work against real open hours before your target date.',
    highlights: [
      'Routines track weekly rhythm gently—no streak guilt.',
      'Start the Focus Timer from any task to log actual time separately.',
    ],
    nav: 'projects',
  },
  {
    id: 'connections-backup',
    eyebrow: 'Step 7 · Sync & Privacy',
    title: 'Connect Canvas, Gmail & Backups',
    description:
      'Pull deadlines from Canvas LMS, Gmail, Google Calendar, Outlook, or pasted syllabi right into your Calendar. Everything persists locally in IndexedDB—export JSON backups anytime in Settings.',
    highlights: [
      'Press ? anytime to reopen this guide or view keyboard shortcuts.',
      'Switch between 5 calm themes (Matcha, Midnight, Paper, Ocean, Lavender) in Settings.',
    ],
    nav: 'connections',
  },
];

export const KEYBOARD_SHORTCUTS: { keys: string[]; label: string; scope?: string }[] = [
  { keys: ['Ctrl', 'K'], label: 'Open Quick Capture (natural language)' },
  { keys: ['N'], label: 'New activity via Quick Capture' },
  { keys: ['?'], label: 'Open Shortcuts & Guide' },
  { keys: ['Ctrl', 'Z'], label: 'Undo last destructive action' },
  { keys: ['Esc'], label: 'Close open dialog, inspector, or guide' },
  { keys: ['G', 'T'], label: 'Go to Today' },
  { keys: ['G', 'W'], label: 'Go to Plan Week' },
  { keys: ['G', 'C'], label: 'Go to Calendar' },
  { keys: ['G', 'I'], label: 'Go to Inbox' },
  { keys: ['G', 'P'], label: 'Go to Projects' },
  { keys: ['G', 'A'], label: 'Go to Academic Hub' },
  { keys: ['G', 'R'], label: 'Go to Routines' },
  { keys: ['G', 'N'], label: 'Go to Insights' },
  { keys: ['G', 'X'], label: 'Go to Connections' },
  { keys: ['G', 'S'], label: 'Go to Settings' },
  { keys: ['F'], label: 'Open Find Time', scope: 'Calendar' },
  { keys: ['T'], label: 'Jump to Today', scope: 'Calendar' },
];

export const SCHEDULING_LEGEND: { type: SchedulingType; desc: string }[] = [
  { type: 'fixed', desc: 'Solid border & locked—asks for confirmation before moving.' },
  { type: 'flexible', desc: 'Dashed border—freely draggable and resizable across open time.' },
  { type: 'tentative', desc: 'Hatched outline—optionally blocks availability.' },
  { type: 'deadline', desc: 'Flag pin marker—never consumes arbitrary busy hours.' },
  { type: 'time_window', desc: 'Must happen between an earliest start and latest end.' },
  { type: 'frequency', desc: 'Flexible rhythm like “3× per week” with zero streak pressure.' },
  { type: 'unscheduled', desc: 'Lives calmly in Inbox with no required date.' },
];
