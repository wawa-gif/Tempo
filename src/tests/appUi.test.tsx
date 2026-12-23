import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { db } from '@/services/database/db';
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
});
