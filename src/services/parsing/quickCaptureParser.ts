import * as chrono from 'chrono-node';
import { addMinutes, setHours, setMinutes } from 'date-fns';
import { toDateKey } from '@/lib/utils';
import type { ActivityType, ParsedQuickCapture, RecurrenceFrequency, SchedulingType } from '@/types/domain';

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  a: 1,
  an: 1,
  two: 2,
  twice: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  once: 1,
  half: 0.5,
};

const DAY_NAME_TO_INDEX: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const DEADLINE_VERB_RE = /\b(submit|due|deadline|turn in|hand in|finish by|complete by|deliver by)\b/i;
const TENTATIVE_RE = /\b(sometime|maybe|probably|tentative|possibly|might|perhaps)\b/i;

function extractDuration(text: string): { minutes?: number; matchedText?: string } {
  // e.g., "for 2 hours", "for 1.5 hrs", "for 45 minutes", "for 2h 30m", "for an hour", "for half an hour"
  const combo = text.match(/\bfor\s+(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\s*(?:and\s*)?(\d+)\s*(?:m|min|mins|minute|minutes)\b/i);
  if (combo) {
    const h = parseFloat(combo[1] ?? '0');
    const m = parseInt(combo[2] ?? '0', 10);
    return { minutes: Math.round(h * 60 + m), matchedText: combo[0] };
  }

  const halfHour = text.match(/\bfor\s+half\s+(?:an\s+)?hour\b/i);
  if (halfHour) return { minutes: 30, matchedText: halfHour[0] };

  const numeric = text.match(
    /\bfor\s+(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|an?|half)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/i,
  );
  if (numeric) {
    const rawNum = (numeric[1] ?? '1').toLowerCase();
    const val = WORD_NUMBERS[rawNum] ?? parseFloat(rawNum);
    const unit = (numeric[2] ?? 'h').toLowerCase();
    if (!Number.isNaN(val) && val > 0) {
      const minutes = unit.startsWith('h') ? Math.round(val * 60) : Math.round(val);
      return { minutes, matchedText: numeric[0] };
    }
  }

  return {};
}

function extractRecurrence(text: string): {
  recurrence?: ParsedQuickCapture['recurrence'];
  matchedTexts: string[];
} {
  const matchedTexts: string[] = [];

  // Frequency-based: "three times a week", "2x per week", "twice a week", "once a month"
  const freqMatch = text.match(
    /\b(once|twice|(\d+|one|two|three|four|five|six|seven)(?:\s*x|\s+times?))\s+(?:a|per|every)\s+(day|week|month)\b/i,
  );
  if (freqMatch) {
    const rawLead = (freqMatch[1] ?? '').toLowerCase();
    let times = 1;
    if (rawLead === 'once') times = 1;
    else if (rawLead === 'twice') times = 2;
    else {
      const token = (freqMatch[2] ?? '1').toLowerCase();
      times = WORD_NUMBERS[token] ?? parseInt(token, 10) ?? 1;
    }
    const unit = (freqMatch[3] ?? 'week').toLowerCase();
    const frequency: RecurrenceFrequency =
      unit === 'day' ? 'daily' : unit === 'month' ? 'monthly' : 'weekly';
    matchedTexts.push(freqMatch[0]);
    return {
      recurrence: {
        kind: 'frequency',
        frequency,
        interval: 1,
        selectedDays: [],
        timesPerPeriod: Math.max(1, times),
      },
      matchedTexts,
    };
  }

  // Every weekday list: "every Monday and Wednesday", "every mon, wed, fri"
  const everyDaysMatch = text.match(
    /\bevery\s+((?:(?:sun|mon|tues?|wed|thurs?|fri|sat)(?:day)?(?:\s*,\s*|\s+and\s+|\s+)?)+)/i,
  );
  if (everyDaysMatch) {
    const rawList = (everyDaysMatch[1] ?? '').toLowerCase();
    const tokens = rawList.match(/(?:sun|mon|tues?|wed|thurs?|fri|sat)(?:day)?/gi) ?? [];
    const days = Array.from(
      new Set(
        tokens
          .map((t) => DAY_NAME_TO_INDEX[t.toLowerCase()])
          .filter((d): d is number => d !== undefined),
      ),
    ).sort((a, b) => a - b);
    if (days.length > 0) {
      matchedTexts.push(everyDaysMatch[0]);
      return {
        recurrence: {
          kind: 'calendar',
          frequency: 'weekly',
          interval: 1,
          selectedDays: days,
        },
        matchedTexts,
      };
    }
  }

  // "every day" / "daily" / "every evening" / "every morning"
  const dailyMatch = text.match(/\b(daily|every\s+(?:day|morning|afternoon|evening|night))\b/i);
  if (dailyMatch) {
    matchedTexts.push(dailyMatch[0]);
    return {
      recurrence: {
        kind: 'calendar',
        frequency: 'daily',
        interval: 1,
        selectedDays: [0, 1, 2, 3, 4, 5, 6],
      },
      matchedTexts,
    };
  }

  const weeklyMatch = text.match(/\b(weekly|every\s+week)\b/i);
  if (weeklyMatch) {
    matchedTexts.push(weeklyMatch[0]);
    return {
      recurrence: {
        kind: 'frequency',
        frequency: 'weekly',
        interval: 1,
        selectedDays: [],
        timesPerPeriod: 1,
      },
      matchedTexts,
    };
  }

  const monthlyMatch = text.match(/\b(monthly|every\s+month)\b/i);
  if (monthlyMatch) {
    matchedTexts.push(monthlyMatch[0]);
    return {
      recurrence: {
        kind: 'frequency',
        frequency: 'monthly',
        interval: 1,
        selectedDays: [],
        timesPerPeriod: 1,
      },
      matchedTexts,
    };
  }

  return { matchedTexts };
}

function cleanTitle(raw: string, removals: string[]): string {
  let out = raw;
  for (const r of removals) {
    if (!r) continue;
    out = out.replace(r, ' ');
  }
  out = out
    .replace(/\b(at|on|by|before|for|from|until|sometime|maybe|tentative|possibly|perhaps)\s*$/i, '')
    .replace(/^\s*(on|at|by|before)\s+/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,.\-–—\s]+|[,.\-–—\s]+$/g, '')
    .trim();
  return out || raw.trim();
}

/**
 * Deterministic natural-language parser powered by chrono-node + local rules.
 * Zero paid AI API required.
 */
export function parseQuickCapture(
  rawInput: string,
  referenceDate = new Date(),
): ParsedQuickCapture {
  const raw = rawInput.trim();
  if (!raw) {
    return {
      raw: '',
      title: '',
      type: 'task',
      schedulingType: 'unscheduled',
      confidenceNotes: [],
    };
  }

  const removals: string[] = [];
  const confidenceNotes: string[] = [];

  // 1. Duration
  const dur = extractDuration(raw);
  if (dur.matchedText) {
    removals.push(dur.matchedText);
    confidenceNotes.push(`Duration: ${dur.minutes}m`);
  }

  // 2. Recurrence
  const rec = extractRecurrence(raw);
  removals.push(...rec.matchedTexts);
  if (rec.recurrence) {
    confidenceNotes.push(
      rec.recurrence.kind === 'frequency'
        ? `Routine: ${rec.recurrence.timesPerPeriod}×/${rec.recurrence.frequency === 'weekly' ? 'wk' : rec.recurrence.frequency === 'monthly' ? 'mo' : 'day'}`
        : `Recurring: ${rec.recurrence.frequency}`,
    );
  }

  // 3. Tentative detection
  const isTentative = TENTATIVE_RE.test(raw);
  const tentativeMatch = raw.match(TENTATIVE_RE);
  if (tentativeMatch) {
    confidenceNotes.push('Marked tentative');
  }

  // 4. Date/time extraction via chrono-node (strip recurrence text first so "every Mon" isn't misparsed)
  let workingForChrono = raw;
  for (const r of removals) {
    workingForChrono = workingForChrono.replace(r, ' ');
  }

  // Handle "next weekend" nicely
  const nextWeekendMatch = workingForChrono.match(/\bnext\s+weekend\b/i);
  let chronoResults = chrono.parse(workingForChrono, referenceDate, { forwardDate: true });
  let date: Date | undefined;
  let startTime: Date | undefined;
  let endTime: Date | undefined;
  let hasExplicitTime = false;
  let isAllDay = false;

  if (nextWeekendMatch) {
    const dayOfWeek = referenceDate.getDay();
    const daysUntilSat = ((6 - dayOfWeek + 7) % 7) + (dayOfWeek === 6 ? 7 : 0);
    const sat = new Date(referenceDate);
    sat.setDate(sat.getDate() + daysUntilSat);
    sat.setHours(10, 0, 0, 0);
    date = sat;
    isAllDay = true;
    removals.push(nextWeekendMatch[0]);
    confidenceNotes.push('Next weekend');
  } else if (chronoResults.length > 0) {
    const first = chronoResults[0]!;
    const parsedDate = first.start.date();
    hasExplicitTime = first.start.isCertain('hour');
    date = parsedDate;

    // Remove the chrono match (plus optional trailing/leading preposition like "on" or "by")
    removals.push(first.text);
    const preRegex = new RegExp(`\\b(?:at|on|by|before)\\s+${first.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
    const preMatch = raw.match(preRegex);
    if (preMatch) removals.push(preMatch[0]);

    if (hasExplicitTime) {
      startTime = parsedDate;
      if (first.end) {
        endTime = first.end.date();
      } else {
        endTime = addMinutes(startTime, dur.minutes ?? 60);
      }
      confidenceNotes.push('Specific date & time detected');
    } else {
      isAllDay = true;
      confidenceNotes.push('Date detected');
    }
  } else if (/\btonight\b/i.test(workingForChrono)) {
    date = setMinutes(setHours(new Date(referenceDate), 19), 0);
    startTime = date;
    endTime = addMinutes(startTime, dur.minutes ?? 60);
    hasExplicitTime = true;
    removals.push('tonight');
  }

  let earliestStart: string | undefined;
  let latestEnd: string | undefined;
  let uncertain = false;
  let uncertaintyReason: string | undefined;

  // Detect explicit time-window syntax: "between 4 PM and 8 PM"
  const windowMatch = workingForChrono.match(
    /\bbetween\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s+and\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i,
  );
  if (windowMatch) {
    const startParsed = chrono.parseDate(windowMatch[1]!, referenceDate);
    const endParsed = chrono.parseDate(windowMatch[2]!, referenceDate);
    if (startParsed && endParsed) {
      earliestStart = `${String(startParsed.getHours()).padStart(2, '0')}:${String(startParsed.getMinutes()).padStart(2, '0')}`;
      latestEnd = `${String(endParsed.getHours()).padStart(2, '0')}:${String(endParsed.getMinutes()).padStart(2, '0')}`;
      removals.push(windowMatch[0]);
      confidenceNotes.push(`Time window: ${earliestStart}–${latestEnd}`);
    }
  }

  // Flag ambiguous phrasing so Tempo never silently guesses a firm date
  if (/\b(soon|later|eventually|next\s+month\s+ish|sometime|maybe|probably)\b/i.test(raw) && !hasExplicitTime) {
    uncertain = true;
    uncertaintyReason = 'Timing phrase is ambiguous — confirm a date or keep it in Inbox.';
  }

  // 5. Deadline detection
  const hasDeadlineVerb = DEADLINE_VERB_RE.test(raw);
  const hasByOrBefore = /\b(by|before|due)\b/i.test(raw);
  const isDeadline = Boolean(date && (hasDeadlineVerb || (hasByOrBefore && !dur.minutes)));

  // 6. Classify type & schedulingType
  let type: ActivityType = 'task';
  let schedulingType: SchedulingType = 'unscheduled';

  if (rec.recurrence) {
    type = 'routine';
    schedulingType = rec.recurrence.kind === 'frequency' ? 'frequency' : 'fixed';
  } else if (earliestStart && latestEnd) {
    type = 'task';
    schedulingType = 'time_window';
  } else if (isDeadline) {
    type = 'deadline';
    schedulingType = 'deadline';
  } else if (isTentative) {
    type = /\b(meet|friends|hang|coffee|dinner|lunch|visit)\b/i.test(raw) ? 'personal_plan' : 'task';
    schedulingType = 'tentative';
    if (tentativeMatch) removals.push(tentativeMatch[0]);
  } else if (startTime && endTime) {
    type = /\b(class|lecture|meeting|call|appointment|exam|quiz|interview|dinner|lunch|coffee)\b/i.test(
      raw,
    )
      ? 'event'
      : 'task';
    schedulingType = type === 'event' ? 'fixed' : 'flexible';
  } else if (date) {
    type = 'task';
    schedulingType = 'flexible';
  } else if (dur.minutes) {
    type = 'task';
    schedulingType = 'unscheduled';
  } else {
    type = 'task';
    schedulingType = 'unscheduled';
  }

  // Keep leading action verbs like "Submit" in deadline titles (don't strip DEADLINE_VERB_RE!)
  const title = cleanTitle(raw, removals);

  const result: ParsedQuickCapture = {
    raw,
    title,
    type,
    schedulingType,
    date,
    startTime: isDeadline ? undefined : startTime,
    endTime: isDeadline ? undefined : endTime,
    estimatedDuration: dur.minutes ?? (startTime && endTime ? Math.max(15, Math.round((endTime.getTime() - startTime.getTime()) / 60000)) : undefined),
    deadline: isDeadline && date ? (hasExplicitTime ? date.toISOString() : toDateKey(date)) : undefined,
    deadlineHasTime: isDeadline ? hasExplicitTime : undefined,
    isAllDay: isAllDay && !isDeadline,
    recurrence: rec.recurrence,
    confidenceNotes,
    uncertain,
    uncertaintyReason,
    earliestStart,
    latestEnd,
  };

  return result;
}
