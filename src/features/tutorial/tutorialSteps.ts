import type { CalendarViewMode, NavSection, SchedulingType } from '@/types/domain';

export interface TutorialStep {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  highlights: string[];
  howToOperate: string[];
  proTip?: string;
  demoGuideId: string;
  spotlightSelector?: string;
  spotlightLabel?: string;
  nav: NavSection;
  calendarView?: CalendarViewMode;
  actionKind?:
    | 'sample_week'
    | 'quick_capture'
    | 'find_time'
    | 'open_plan_week'
    | 'open_academic';
}

export interface EssentialGuideStep {
  action: string;
  detail: string;
}

export interface EssentialGuideExample {
  input: string;
  result: string;
}

export interface EssentialGuide {
  id: string;
  title: string;
  subtitle: string;
  icon:
    | 'sun'
    | 'sparkles'
    | 'layout'
    | 'calendar'
    | 'inbox'
    | 'graduation'
    | 'plug'
    | 'settings';
  whenToUse: string;
  steps: EssentialGuideStep[];
  examples?: EssentialGuideExample[];
  tips: string[];
  tryAction: {
    label: string;
    nav?: NavSection;
    calendarView?: CalendarViewMode;
    openModal?: 'quick_capture' | 'find_time';
  };
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    eyebrow: 'Step 1 · Philosophy',
    title: 'Welcome to Tempo',
    description:
      'Time is a resource, not a container. Your Today dashboard uses a Now / Next / Later decision layout so you always see what is happening, what comes next, and how much open time remains.',
    highlights: [
      'Click any open gap on the Daily Timeline to plan, protect rest, or ask “What fits?”.',
      'Link up to 3 Daily Priorities straight to existing activities—no duplicate records.',
    ],
    howToOperate: [
      'Check the NOW & NEXT hero cards first to see your current block or open window until your next commitment.',
      'Tap “What can I do right now?” to get ranked suggestions filtered by your free minutes and current energy.',
      'Review “Needs Your Attention” (top 3–4 items) for moved deadlines, overdue work, or unprepped due dates.',
      'Use “Customize Today” (sliders icon) to hide or reorder sections, and tap “I’m done for today” at night to carry unfinished items forward.',
    ],
    proTip: 'If your workspace is empty, load the sample student week below to practice moving blocks safely—you can remove it anytime in Settings.',
    demoGuideId: 'daily-rhythm',
    spotlightSelector: '[data-tour="today-hero"]',
    spotlightLabel: 'Your Now & Next decision hero',
    nav: 'today',
    actionKind: 'sample_week',
  },
  {
    id: 'quick-capture',
    eyebrow: 'Step 2 · Effortless Capture',
    title: 'Capture in seconds with Ctrl+K',
    description:
      'Type naturally—Tempo parses dates, times, durations, time windows, deadlines, and routines locally with zero paid AI APIs. Uncertain phrases are flagged instead of silently guessed.',
    highlights: [
      '“Study algorithms tomorrow at 2 PM for 2 hours” → Calendar block',
      '“Exercise between 4 PM and 8 PM tomorrow” → Time window',
      '“Learn Kotlin” → Saved quietly to Inbox',
    ],
    howToOperate: [
      'Press Ctrl+K (Cmd+K on Mac) or N from anywhere—or tap the + FAB on mobile.',
      'Type your sentence and glance at the live Parsed Preview chips below the input.',
      'Tap quick-pick chips for recent Life Spaces, Durations, or Projects to tag it in one click.',
      'If Tempo shows a yellow “Please confirm date & time” warning, click “Adjust date, time, space or type” to verify before pressing Enter.',
    ],
    proTip: 'Click “Save as template” inside the preview to reuse recurring capture setups (like weekly study blocks) with one tap.',
    demoGuideId: 'quick-capture',
    spotlightSelector: '[data-tour="quick-capture-btn"]',
    spotlightLabel: 'Click here or press Ctrl+K anytime',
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
    howToOperate: [
      'Use the top title bar to drop unscheduled thoughts instantly with just a title + Enter.',
      'Use the checkboxes to bulk-assign a Life Space, archive, or delete multiple rows at once.',
      'Click the “⋯” menu on any row to Find time & schedule, Start focus, Duplicate, Complete, Archive, or Delete.',
      'Click any row title to open the right-hand Activity Inspector where you can add subtasks, link a project, or attach multiple sessions.',
    ],
    proTip: 'Deleting a scheduled session removes only that calendar block—your parent activity stays safely in Inbox or its Project.',
    demoGuideId: 'activities-reschedule',
    spotlightSelector: '[data-tour="inbox-capture"]',
    spotlightLabel: 'Drop title-only ideas here',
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
      'Use Find Time (F) to find either a single block or a balanced multi-day split plan.',
    ],
    howToOperate: [
      'Check each day column in Availability Mode to spot total open hours and your longest uninterrupted block.',
      'Press F (or click “Find Time”) to search by duration, date range, earliest/latest time, and preferred days.',
      'Switch between “Single block” and “Split across days” to set min/max session lengths and breaks.',
      'Review Tempo’s explanation if space is tight, then click “Book” or “Book split plan” (with one-click Undo).',
    ],
    proTip: 'Try the new Timeline tab for a horizontal 7-day comparison of open pockets, or Month → Capacity for workload load badges.',
    demoGuideId: 'calendar-availability',
    spotlightSelector: '[data-tour="calendar-find-time"]',
    spotlightLabel: 'Search single or split open slots',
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
    howToOperate: [
      'Drag flexible (dashed) blocks to any new time or day; pull the bottom handle to resize in 15-minute increments.',
      'Use “Quiet hrs folded / All 24h” to collapse sleeping hours so your active day gets more room.',
      'Open “Inbox Tray” (desktop) to drag unscheduled tasks straight onto the calendar grid.',
      'Switch to Plan Week (G W) when you want unscheduled work side-by-side with a live Workload Capacity Ledger.',
    ],
    proTip: 'Hit Ctrl+Z right after any drag, delete, or booking to undo it immediately.',
    demoGuideId: 'plan-week',
    spotlightSelector: '[data-tour="calendar-views"]',
    spotlightLabel: 'Switch between all 8 Calendar views',
    nav: 'calendar',
    calendarView: 'week',
    actionKind: 'open_plan_week',
  },
  {
    id: 'projects-routines',
    eyebrow: 'Step 6 · Long-Term Pace',
    title: 'Projects, Routines & Focus',
    description:
      'Group tasks into Projects with Kanban boards, milestones, and pacing alerts that compare remaining work against real open hours before your target date. Use Academic Hub for terms and courses.',
    highlights: [
      'Routines track weekly rhythm gently—no streak guilt.',
      'Start the Focus Timer from any task to log actual time separately.',
    ],
    howToOperate: [
      'Create a Project and switch between Overview, Task List, Kanban Board, Timeline, and Milestones.',
      'Schedule tasks right from a project page—Tempo warns non-intrusively if remaining work exceeds free time before the deadline.',
      'Open Academic (G A) to group classes/exams by term and course code, then click “Prep plan” on any deadline to auto-split study sessions.',
      'Tap “Focus” on any activity card or inspector to record actual time spent separately from your estimate.',
    ],
    proTip: 'Coursework % in Academic Hub tracks completed tasks only—never academic grades.',
    demoGuideId: 'projects-academic',
    spotlightSelector: '[data-tour="nav-academic"]',
    spotlightLabel: 'Courses & Assignment Prep live here',
    nav: 'projects',
    actionKind: 'open_academic',
  },
  {
    id: 'connections-backup',
    eyebrow: 'Step 7 · Sync & Privacy',
    title: 'Connect Canvas, Gmail & Backups',
    description:
      'Pull deadlines from Canvas LMS, Gmail, Google Calendar, Outlook, or pasted syllabi right into your Calendar. Everything persists locally in IndexedDB—export JSON backups anytime in Settings.',
    highlights: [
      'Press ? anytime to reopen Guides, Shortcuts & the Visual Legend.',
      'Switch between 5 calm themes (Matcha, Midnight, Paper, Ocean, Lavender) in Settings.',
    ],
    howToOperate: [
      'For instant zero-setup import, paste an email or syllabus (or upload .ics / .eml) into the Instant Scanner on Connections.',
      'Review each row: edit titles/dates inline, inspect “Needs review” or “Possible duplicate” badges, check what to keep, then import.',
      'To auto-sync Canvas or external .ics links on GitHub Pages, configure a custom CORS proxy URL under Advanced (see INTEGRATIONS_SETUP.md).',
      'Open Settings → Data & Backup regularly to export a JSON backup (API tokens and Supabase keys are automatically stripped).',
    ],
    proTip: 'If a Canvas deadline moves earlier than a linked study session, Tempo preserves your notes/sessions and flags a deadline conflict for review.',
    demoGuideId: 'connections-canvas',
    spotlightSelector: '[data-tour="connections-scanner"]',
    spotlightLabel: 'Paste syllabi or drop .ics / .eml here',
    nav: 'connections',
  },
];

export const ESSENTIAL_GUIDES: EssentialGuide[] = [
  {
    id: 'daily-rhythm',
    title: 'Daily Rhythm (Today)',
    subtitle: 'Run your day with Now, Next, Later',
    icon: 'sun',
    whenToUse: 'Open Today each morning and briefly at night to decide what deserves attention without rebuilding your whole schedule.',
    steps: [
      {
        action: 'Read the NOW & NEXT hero',
        detail:
          'When a block is active, NOW shows remaining time plus Focus, Complete, and Reschedule buttons. When free, it shows how many minutes until NEXT and suggests up to two optional tasks that fit.',
      },
      {
        action: 'Pick something that fits your moment',
        detail:
          'Tap “What can I do right now?” or “Finish in 30m” from Daily Actions. Filter by available minutes (5m–2h) and energy level (low/medium/high). Tempo explains why each task is suggested.',
      },
      {
        action: 'Clear only what matters in Needs Your Attention',
        detail:
          'Tempo surfaces at most 3–4 prioritized items: moved-deadline conflicts, overdue tasks, unprepped deadlines (click “Plan prep”), or approaching milestones.',
      },
      {
        action: 'Act directly on open gaps in the Timeline',
        detail:
          'Between commitments, open pockets show buttons to “What fits?”, “Protect” (marks rest time so Find Time skips it), or “Plan” (opens Quick Capture prefilled to that gap).',
      },
      {
        action: 'Pin up to 3 linked Priorities',
        detail:
          'Use the dropdown in Today’s Priorities to link existing tasks rather than duplicating them. Completing a priority marks the real underlying activity complete everywhere.',
      },
      {
        action: 'Close calmly with “I’m done for today”',
        detail:
          'Review completed items, carry unfinished blocks to tomorrow or send them back to Inbox, jot an optional note/mood, and pick tomorrow’s priorities—no streaks or guilt.',
      },
    ],
    tips: [
      'Click the sliders icon next to “I’m done for today” to hide or reorder any Today section.',
      'Your Today layout preferences persist locally in IndexedDB.',
    ],
    tryAction: { label: 'Open Today Dashboard', nav: 'today' },
  },
  {
    id: 'quick-capture',
    title: 'Quick Capture (Ctrl+K)',
    subtitle: 'Natural language parsing & templates',
    icon: 'sparkles',
    whenToUse: 'Anytime an idea, class, deadline, or routine pops into your head—aim for under 5 seconds.',
    steps: [
      {
        action: 'Open Quick Capture from anywhere',
        detail:
          'Press Ctrl+K (Cmd+K on Mac) or N on desktop, or tap the floating + button on mobile.',
      },
      {
        action: 'Type naturally in one line',
        detail:
          'Include a date, start time, duration (“for 90 minutes”), time window (“between 4 PM and 8 PM”), deadline keyword (“submit”, “due”, “by”), or recurrence (“every Monday and Wednesday” / “3 times a week”).',
      },
      {
        action: 'Check the live Parsed Preview',
        detail:
          'Confirm the title, date/time chip, scheduling badge, and any yellow warning banner. Tempo flags ambiguous words like “sometime”, “maybe”, or “soon” instead of guessing a firm date.',
      },
      {
        action: 'Tag faster with quick-pick chips',
        detail:
          'Click Space, Length, or Project chips directly below the preview to assign metadata without opening the full adjustment grid.',
      },
      {
        action: 'Override or save as a reusable template',
        detail:
          'Click “Adjust date, time, space or type” to fine-tune fields inline, or click “Save as template” to pin frequent captures inside the empty Quick Capture screen.',
      },
      {
        action: 'Press Enter to save (Ctrl+Z to undo)',
        detail:
          'With no date/time, the item goes quietly to Inbox. A confirmation toast always offers Undo.',
      },
    ],
    examples: [
      { input: 'Study algorithms tomorrow at 2 PM for 2 hours', result: 'Flexible 2h Calendar session' },
      { input: 'Exercise between 4 PM and 8 PM tomorrow', result: 'Time Window (16:00–20:00)' },
      { input: 'Submit research paper Friday at 11:59 PM', result: 'Deadline flag marker' },
      { input: 'Gym three times a week', result: 'Frequency routine (3× / week)' },
      { input: 'Meet Alex sometime next weekend', result: 'Tentative + confirmation warning' },
      { input: 'Learn Kotlin', result: 'Unscheduled Inbox task' },
    ],
    tips: [
      'No AI API key or internet connection is used—parsing runs 100% locally via chrono-node and deterministic rules.',
      'Your last-used Life Spaces, Projects, and Durations bubble to the front automatically.',
    ],
    tryAction: { label: 'Try Quick Capture', openModal: 'quick_capture' },
  },
  {
    id: 'plan-week',
    title: 'Plan My Week',
    subtitle: 'Balance work against real capacity',
    icon: 'layout',
    whenToUse: 'Once a week (or whenever your schedule shifts) to place unscheduled work into realistic open windows.',
    steps: [
      {
        action: 'Choose a planning horizon',
        detail:
          'Pick Today, This week, Next week, or Custom (up to 14 days) in the top-right toggle.',
      },
      {
        action: 'Check the Workload Capacity Ledger',
        detail:
          'Compare Planning hours, Protected time, Usable capacity, Already scheduled, and Unscheduled work. Tempo subtracts already-scheduled sessions from estimates so work is never double-counted.',
      },
      {
        action: 'Filter & sort the “To plan” backlog',
        detail:
          'Slice by All, Inbox, Projects, or Deadlines, and sort by Priority, Deadline, or Shortest remaining duration.',
      },
      {
        action: 'Place work via drag-and-drop OR keyboard',
        detail:
          'On desktop, drag any task card straight onto an open window inside a day column. On touch/keyboard, tap a task card to select it, then tap “Place” on any open window.',
      },
      {
        action: 'Use the inline Split Plan assistant',
        detail:
          'With a multi-hour task selected, inspect the “Suggested split plan” at the bottom of the left panel and click “Approve & book N sessions” to spread it evenly across days.',
      },
      {
        action: 'Adjust or unbook individual sessions',
        detail:
          'Hover any flexible session inside a day column and click the trash icon to remove just that time block—the parent activity stays safely in your backlog.',
      },
    ],
    tips: [
      'A yellow “Capacity shortfall” badge means unfinished work exceeds open hours—consider deferring low-priority tasks, shortening estimates, or trimming protected blocks temporarily.',
      'Shortcut: press G then W from anywhere to jump straight to Plan Week.',
    ],
    tryAction: { label: 'Open Plan My Week', nav: 'plan' },
  },
  {
    id: 'calendar-availability',
    title: 'Calendar & Find Time',
    subtitle: '8 views including Availability & Timeline',
    icon: 'calendar',
    whenToUse: 'When inspecting your schedule from different angles or searching for calm uninterrupted blocks before a deadline.',
    steps: [
      {
        action: 'Pick the right Calendar view',
        detail:
          'Use Day / Week for drag-and-resize editing, Timeline for a 7-day horizontal comparison, Month (toggle Events | Capacity for Open/Light/Moderate/Busy load badges), Year, Agenda, Availability, or Workload.',
      },
      {
        action: 'Read Availability Mode accurately',
        detail:
          'Overlapping events are mathematically merged (interval union) so concurrent commitments are never double-counted. Protected personal time and optional travel buffers are excluded automatically.',
      },
      {
        action: 'Drag, resize & fold quiet hours',
        detail:
          'Drag flexible (dashed) blocks to move them; pull the bottom edge to resize. Fixed (solid + locked) blocks prompt before moving. Toggle “Quiet hrs folded” to hide sleeping hours.',
      },
      {
        action: 'Run Find Time (press F)',
        detail:
          'Choose an existing activity (or create a new one), set duration, date range, time-of-day (Any / Morning / Afternoon / Evening), preferred weekdays, and buffer toggle.',
      },
      {
        action: 'Use Single block vs. Split across days',
        detail:
          'When no single uninterrupted window exists, switch to “Split across days”, tune min/max session sizes and breaks, read the constraint explanation, and book all parts in one click.',
      },
    ],
    tips: [
      'Press T inside Calendar anytime to jump back to today.',
      'In Timeline or Month Capacity view, clicking any open gap or day opens either Quick Capture or that day’s detailed schedule.',
    ],
    tryAction: { label: 'Open Availability View', nav: 'calendar', calendarView: 'availability' },
  },
  {
    id: 'activities-reschedule',
    title: 'Activities, Sessions & Rescheduling',
    subtitle: 'Single source of truth without duplicates',
    icon: 'inbox',
    whenToUse: 'When a big task needs multiple work sessions, or when a planned block gets missed and needs to move.',
    steps: [
      {
        action: 'Understand Activity vs. ScheduledSession',
        detail:
          'One Activity owns title, notes, subtasks, priority, project, and deadline. It can have 0 sessions (Inbox), 1 session, or many sessions—renaming it updates every linked block immediately.',
      },
      {
        action: 'Attach multiple work sessions',
        detail:
          'Click any task to open the Activity Inspector, then add sessions under “Scheduled Sessions” (or schedule via Find Time). Completing one session logs actual time without prematurely completing the whole task.',
      },
      {
        action: 'Reschedule missed or flexible blocks safely',
        detail:
          'Click “Reschedule” on Today’s hero card or timeline menu to open Smart Reschedule. Preview choices: Later today, Tomorrow, Next balanced slot, Split into smaller sessions, or Return to Inbox.',
      },
      {
        action: 'Triage Inbox without pressure',
        detail:
          'Keep unscheduled ideas in Inbox indefinitely. Use bulk checkboxes to assign spaces/archive, or use a row’s “⋯” menu for Find time, Focus, Duplicate, Archive, or Delete.',
      },
      {
        action: 'Record actual effort with Focus Mode',
        detail:
          'Click “Focus” inside the inspector or Today card to start the persistent timer bar. Finishing logs actual duration separately from your original estimate.',
      },
    ],
    tips: [
      'Deadlines are rendered as crisp flag markers—they never eat up fake busy hours on your calendar.',
      'Use Ctrl+Z immediately after moving or deleting a session to undo.',
    ],
    tryAction: { label: 'Open Inbox', nav: 'inbox' },
  },
  {
    id: 'projects-academic',
    title: 'Projects, Academic Hub & Prep',
    subtitle: 'Terms, courses & assignment breakdown',
    icon: 'graduation',
    whenToUse: 'When juggling multi-week projects, semester courses, exams, or large Canvas assignments.',
    steps: [
      {
        action: 'Create Projects with conflict checking',
        detail:
          'In Projects (G P), track Overview, Task List, Kanban Board (drag between columns), Timeline, and Milestones. Tempo compares remaining estimated work against open hours before the target date.',
      },
      {
        action: 'Set up an Academic Term',
        detail:
          'In Academic Hub (G A), click “New term” to organize your active semester. When a term ends, click “Archive term”—your historical assignments and notes stay intact.',
      },
      {
        action: 'Add Courses by code',
        detail:
          'Click “Add course” and enter the course code (e.g., CS 301). Canvas-imported assignments matching that code group into the course card automatically.',
      },
      {
        action: 'Turn any deadline into a Preparation Plan',
        detail:
          'Click “Prep plan” on a deadline (in Academic Hub, Activity Inspector, Needs Attention, or Plan Week). Pick one of 6 editable templates (Programming, Lab Report, Research Paper, Exam, Presentation, Group Project) or customize steps.',
      },
      {
        action: 'Apply & auto-book study blocks',
        detail:
          'Preview the split study schedule before the due date, choose your max session length (1h / 1.5h / 2h), and click “Apply prep plan” to attach subtasks and book linked study sessions (Undo supported).',
      },
    ],
    tips: [
      'Academic Hub reports coursework task completion percentage only—it never interprets completion as a course grade.',
      'Link a Project and a Life Space together so Insights shows balanced time distribution.',
    ],
    tryAction: { label: 'Open Academic Hub', nav: 'academic' },
  },
  {
    id: 'connections-canvas',
    title: 'Canvas, Gmail & Syllabi',
    subtitle: 'Bring external deadlines in safely',
    icon: 'plug',
    whenToUse: 'When syncing assignments from Canvas LMS, reading emails/syllabi, or importing .ics calendar files.',
    steps: [
      {
        action: 'Fastest start: Instant Scanner (zero setup)',
        detail:
          'Paste a professor email, announcement, or syllabus into the scanner box—or upload a .ics / .eml file. No OAuth or tokens needed.',
      },
      {
        action: 'Review before importing',
        detail:
          'Every detected line is editable inline (title + date). Uncertain items show “Needs review”, matching items show “Possible duplicate”, and checkboxes let you pick exactly what enters Tempo.',
      },
      {
        action: 'Connect Canvas LMS (.ics or API token)',
        detail:
          'Choose Calendar Feed (.ics) for simplicity (Canvas limits .ics feeds to 30d past / 366d ahead), or API Token for full paginated term discovery. On static GitHub Pages, provide an optional custom Cloudflare Worker proxy URL under Advanced (see INTEGRATIONS_SETUP.md).',
      },
      {
        action: 'Handle moved or removed assignments safely',
        detail:
          'If a deadline changes upstream, Tempo updates it in place while keeping your local notes, subtasks, and sessions—and flags a conflict if a session now ends after the new due date. Items dropped from a feed are marked unavailable instead of deleted.',
      },
    ],
    tips: [
      'API tokens and Gmail OAuth tokens are excluded from exported JSON backups.',
      'Click “Show synced items” on any connection card to verify the exact date span pulled.',
    ],
    tryAction: { label: 'Open Connections', nav: 'connections' },
  },
  {
    id: 'routines-settings',
    title: 'Routines, Reminders & Backups',
    subtitle: 'Calm habits, alerts & data safety',
    icon: 'settings',
    whenToUse: 'When setting up recurring classes/habits, configuring quiet hours, changing themes, or safeguarding your local data.',
    steps: [
      {
        action: 'Create Calendar vs. Frequency routines',
        detail:
          'In Routines (G R), use Calendar rules for fixed class times (e.g., Mon/Wed 10 AM) and Frequency rules for flexible rhythms (e.g., “Exercise 3×/week” with zero streak guilt).',
      },
      {
        action: 'Edit recurring occurrences with scope',
        detail:
          'When opening a recurring block, choose whether edits or deletions apply to “This occurrence”, “This and future occurrences”, or “All occurrences”.',
      },
      {
        action: 'Configure Reminders & Quiet Hours',
        detail:
          'In Settings → Reminders & Quiet Hours, set event/deadline lead times and overnight quiet hours. Browser notifications fire only in active tabs (no background OS push server is configured).',
      },
      {
        action: 'Customize themes, planning hours & protected rest',
        detail:
          'Pick from Matcha, Midnight, Paper, Ocean, or Lavender, override your accent color, choose comfortable/compact density, and define recurring Protected Personal Time blocks.',
      },
      {
        action: 'Export JSON backups regularly',
        detail:
          'Tempo stores data locally inside this browser profile’s IndexedDB (separate between localhost and GitHub Pages). Use Settings → Export JSON Backup regularly, or configure optional Supabase sync (see SYNC_SETUP.md).',
      },
    ],
    tips: [
      'Press ? anywhere in Tempo to reopen How-To Guides, Shortcuts, or the Scheduling Visual Legend.',
      'Clearing browser site storage permanently deletes local IndexedDB data—keep periodic JSON backups.',
    ],
    tryAction: { label: 'Open Settings', nav: 'settings' },
  },
];

export const KEYBOARD_SHORTCUTS: { keys: string[]; label: string; scope?: string }[] = [
  { keys: ['Ctrl', 'K'], label: 'Open Quick Capture (natural language)' },
  { keys: ['N'], label: 'New activity via Quick Capture' },
  { keys: ['?'], label: 'Open Guides, Shortcuts & Legend' },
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
