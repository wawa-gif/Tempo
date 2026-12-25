import { addDays, setHours, setMinutes, startOfDay } from 'date-fns';
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { db } from '@/services/database/db';
import { toDateKey } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';

describe('Tempo UI integration', () => {
  beforeEach(async () => {
    useUndoStore.setState({ toasts: [] });
    await Promise.all([
      db.activities.clear(),
      db.scheduledSessions.clear(),
      db.lifeSpaces.clear(),
      db.categories.clear(),
      db.projects.clear(),
      db.milestones.clear(),
      db.recurrenceRules.clear(),
      db.userPreferences.clear(),
      db.dailyReflections.clear(),
      db.focusSessions.clear(),
    ]);
    useUiStore.setState({
      activeNav: 'today',
      activeSpaceIds: [],
      activeCategoryIds: [],
      quickCaptureOpen: false,
      quickCapturePrefill: null,
      inspector: null,
    });
  });

  it('captures an unscheduled activity via Quick Capture and displays it in Inbox from IndexedDB', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Wait for initial DB seed & Today dashboard heading
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    });

    // Open Quick Capture using sidebar button
    const quickBtns = screen.getAllByRole('button', { name: /Quick Capture/i });
    await user.click(quickBtns[0]!);

    const input = await screen.findByLabelText('Quick capture input');
    await user.type(input, 'Learn Kotlin');
    await waitFor(() => {
      expect(screen.getByText(/Will save to Inbox/i)).toBeInTheDocument();
    });

    const saveBtn = screen.getByRole('button', { name: /Save to Inbox/i });
    await user.click(saveBtn);

    // Navigate to Inbox (first match is desktop sidebar nav)
    const inboxBtns = screen.getAllByRole('button', { name: /^Inbox/i });
    await user.click(inboxBtns[0]!);

    await waitFor(() => {
      expect(screen.getByText('Learn Kotlin')).toBeInTheDocument();
    });
  });

  it('batch-completes multiple dues via Quick Complete modal and supports Undo', async () => {
    const user = userEvent.setup();
    const now = new Date().toISOString();
    await db.activities.bulkPut([
      {
        id: 'act_due_1',
        title: 'Calculus Problem Set',
        type: 'deadline',
        status: 'todo',
        schedulingType: 'deadline',
        priority: 'high',
        deadline: '2026-12-20',
        deadlineHasTime: false,
        subtasks: [],
        actualDuration: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'act_due_2',
        title: 'Physics Lab Report',
        type: 'deadline',
        status: 'todo',
        schedulingType: 'deadline',
        priority: 'medium',
        deadline: '2026-12-21',
        deadlineHasTime: false,
        subtasks: [],
        actualDuration: 0,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    });

    const qcBtn = await screen.findAllByRole('button', { name: /Quick Complete/i });
    await user.click(qcBtn[0]!);

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Calculus Problem Set')).toBeInTheDocument();
      expect(within(dialog).getByText('Physics Lab Report')).toBeInTheDocument();
    });

    await user.click(within(dialog).getByRole('button', { name: /Select all shown/i }));
    await user.click(within(dialog).getByRole('button', { name: /Complete 2 items/i }));

    await waitFor(async () => {
      expect((await db.activities.get('act_due_1'))?.status).toBe('completed');
      expect((await db.activities.get('act_due_2'))?.status).toBe('completed');
    });

    // Click Undo on the toast
    const undoBtn = await screen.findByRole('button', { name: /Undo/i });
    await user.click(undoBtn);

    await waitFor(async () => {
      expect((await db.activities.get('act_due_1'))?.status).toBe('todo');
      expect((await db.activities.get('act_due_2'))?.status).toBe('todo');
    });
  });

  it('moves today planned tasks across To Do -> In Progress -> Completed with Undo and syncs session status', async () => {
    const user = userEvent.setup();
    const now = new Date();
    const nowIso = now.toISOString();
    const todayStart = startOfDay(now);
    const sessStart = setMinutes(setHours(todayStart, 14), 0).toISOString();
    const sessEnd = setMinutes(setHours(todayStart, 15), 30).toISOString();

    await db.activities.put({
      id: 'act_board_1',
      title: 'Draft research abstract',
      type: 'task',
      status: 'todo',
      schedulingType: 'flexible',
      priority: 'high',
      estimatedDuration: 90,
      actualDuration: 0,
      subtasks: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await db.scheduledSessions.put({
      id: 'sess_board_1',
      activityId: 'act_board_1',
      startTime: sessStart,
      endTime: sessEnd,
      timeZone: 'UTC',
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    render(<App />);
    const board = await screen.findByRole('region', { name: /Daily task board/i });
    const todoCol = within(board).getByRole('region', { name: /To Do column/i });
    const inProgCol = within(board).getByRole('region', { name: /In Progress column/i });
    const doneCol = within(board).getByRole('region', { name: /Completed column/i });

    await waitFor(() => {
      expect(within(todoCol).getByText('Draft research abstract')).toBeInTheDocument();
    });

    // Move To Do -> In Progress
    await user.click(within(todoCol).getByRole('button', { name: /Start Draft research abstract/i }));
    await waitFor(async () => {
      expect(within(inProgCol).getByText('Draft research abstract')).toBeInTheDocument();
      expect((await db.activities.get('act_board_1'))?.status).toBe('in_progress');
      expect((await db.scheduledSessions.get('sess_board_1'))?.status).toBe('in_progress');
    });

    // Move In Progress -> Completed
    await user.click(within(inProgCol).getByRole('button', { name: /^Complete Draft research abstract$/i }));
    await waitFor(async () => {
      expect(within(doneCol).getByText('Draft research abstract')).toBeInTheDocument();
      expect((await db.activities.get('act_board_1'))?.status).toBe('completed');
      expect((await db.scheduledSessions.get('sess_board_1'))?.status).toBe('completed');
    });

    // Undo the most recent move (Completed -> In Progress)
    const undoButtons = await screen.findAllByRole('button', { name: /^Undo$/i });
    await user.click(undoButtons[undoButtons.length - 1]!);
    await waitFor(async () => {
      expect(within(inProgCol).getByText('Draft research abstract')).toBeInTheDocument();
      expect((await db.activities.get('act_board_1'))?.status).toBe('in_progress');
      expect((await db.scheduledSessions.get('sess_board_1'))?.status).toBe('in_progress');
    });
  });

  it('adds a task inline on the Daily Board with preferredDate set to today', async () => {
    const user = userEvent.setup();
    render(<App />);

    const board = await screen.findByRole('region', { name: /Daily task board/i });
    const todoCol = within(board).getByRole('region', { name: /To Do column/i });
    const input = within(todoCol).getByLabelText(/Add task for today/i);

    await user.type(input, 'Prepare slide outline');
    await user.click(within(todoCol).getByRole('button', { name: /^Add$/i }));

    await waitFor(() => {
      expect(within(todoCol).getByText('Prepare slide outline')).toBeInTheDocument();
    });

    const todayKey = toDateKey(new Date());
    const stored = await db.activities.filter((a) => a.title === 'Prepare slide outline').first();
    expect(stored).toBeDefined();
    expect(stored?.status).toBe('todo');
    expect(stored?.preferredDate).toBe(todayKey);
  });

  it('switches the Daily Board between Today and Tomorrow tasks', async () => {
    const user = userEvent.setup();
    const now = new Date();
    const nowIso = now.toISOString();
    const todayKey = toDateKey(now);
    const tomorrowKey = toDateKey(addDays(startOfDay(now), 1));

    await db.activities.bulkPut([
      {
        id: 'act_today_only',
        title: 'Today errand task',
        type: 'task',
        status: 'todo',
        schedulingType: 'flexible',
        priority: 'medium',
        preferredDate: todayKey,
        actualDuration: 0,
        subtasks: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'act_tomorrow_only',
        title: 'Tomorrow study task',
        type: 'task',
        status: 'todo',
        schedulingType: 'flexible',
        priority: 'medium',
        preferredDate: tomorrowKey,
        actualDuration: 0,
        subtasks: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);

    render(<App />);
    const board = await screen.findByRole('region', { name: /Daily task board/i });
    const todoCol = within(board).getByRole('region', { name: /To Do column/i });

    await waitFor(() => {
      expect(within(todoCol).getByText('Today errand task')).toBeInTheDocument();
    });
    expect(within(todoCol).queryByText('Tomorrow study task')).not.toBeInTheDocument();

    await user.click(within(board).getByRole('button', { name: /^Tomorrow$/i }));

    await waitFor(() => {
      expect(within(todoCol).getByText('Tomorrow study task')).toBeInTheDocument();
    });
    expect(within(todoCol).queryByText('Today errand task')).not.toBeInTheDocument();
  });
});
