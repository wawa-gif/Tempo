import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { db } from '@/services/database/db';
import { useUiStore } from '@/stores/uiStore';

describe('Tempo UI integration', () => {
  beforeEach(async () => {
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
});
