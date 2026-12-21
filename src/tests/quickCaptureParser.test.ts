import { describe, expect, it } from 'vitest';
import { parseQuickCapture } from '@/services/parsing/quickCaptureParser';

// Fixed Wednesday reference date: 2026-03-18 10:00 local
const REF_DATE = new Date(2026, 2, 18, 10, 0, 0, 0);

describe('parseQuickCapture', () => {
  it('parses timed study session with duration', () => {
    const res = parseQuickCapture('Study algorithms tomorrow at 2 PM for 2 hours', REF_DATE);
    expect(res.title.toLowerCase()).toContain('study algorithms');
    expect(res.estimatedDuration).toBe(120);
    expect(res.startTime).toBeDefined();
    expect(res.startTime!.getDate()).toBe(19);
    expect(res.startTime!.getHours()).toBe(14);
    expect(res.endTime!.getHours()).toBe(16);
    expect(res.schedulingType).toBe('flexible');
  });

  it('parses fixed class event', () => {
    const res = parseQuickCapture('Class tomorrow at 9 AM', REF_DATE);
    expect(res.title.toLowerCase()).toContain('class');
    expect(res.type).toBe('event');
    expect(res.schedulingType).toBe('fixed');
    expect(res.startTime!.getHours()).toBe(9);
  });

  it('parses deadline without blocking calendar time', () => {
    const res = parseQuickCapture('Submit research paper Friday at 11:59 PM', REF_DATE);
    expect(res.title.toLowerCase()).toContain('submit research paper');
    expect(res.type).toBe('deadline');
    expect(res.schedulingType).toBe('deadline');
    expect(res.deadline).toBeDefined();
    expect(res.deadlineHasTime).toBe(true);
    expect(res.startTime).toBeUndefined();
  });

  it('parses duration-only unscheduled task into Inbox', () => {
    const res = parseQuickCapture('Work on portfolio for 3 hours', REF_DATE);
    expect(res.estimatedDuration).toBe(180);
    expect(res.schedulingType).toBe('unscheduled');
    expect(res.startTime).toBeUndefined();
  });

  it('parses frequency-based routine', () => {
    const res = parseQuickCapture('Gym three times a week', REF_DATE);
    expect(res.type).toBe('routine');
    expect(res.schedulingType).toBe('frequency');
    expect(res.recurrence?.kind).toBe('frequency');
    expect(res.recurrence?.timesPerPeriod).toBe(3);
    expect(res.recurrence?.frequency).toBe('weekly');
  });

  it('parses tentative weekend social plan', () => {
    const res = parseQuickCapture('Meet friends sometime next weekend', REF_DATE);
    expect(res.schedulingType).toBe('tentative');
    expect(res.type).toBe('personal_plan');
    expect(res.date).toBeDefined();
  });

  it('saves plain input with no scheduling info to Inbox', () => {
    const res = parseQuickCapture('Learn Kotlin', REF_DATE);
    expect(res.title).toBe('Learn Kotlin');
    expect(res.schedulingType).toBe('unscheduled');
    expect(res.date).toBeUndefined();
    expect(res.startTime).toBeUndefined();
  });

  it('parses date-only task', () => {
    const res = parseQuickCapture('Buy groceries tomorrow', REF_DATE);
    expect(res.title.toLowerCase()).toContain('buy groceries');
    expect(res.date).toBeDefined();
    expect(res.date!.getDate()).toBe(19);
    expect(res.isAllDay).toBe(true);
  });

  it('parses weekly recurring days', () => {
    const res = parseQuickCapture('CS lecture every Monday and Wednesday at 9:30 AM', REF_DATE);
    expect(res.type).toBe('routine');
    expect(res.recurrence?.kind).toBe('calendar');
    expect(res.recurrence?.selectedDays).toEqual([1, 3]);
  });
});
