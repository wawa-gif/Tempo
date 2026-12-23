import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { db } from '@/services/database/db';
import { useUiStore } from '@/stores/uiStore';

describe('Interactive Tutorial & Quick Reference', () => {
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
      calendarView: 'week',
      tutorialOpen: false,
      tutorialMode: 'tour',
      tutorialStep: 0,
      quickCaptureOpen: false,
      findTimeOpen: false,
      inspector: null,
    });
  });

  it('walks through all 7 interactive tour steps, transitions live routes/views, persists tutorialCompleted, and opens Shortcuts reference', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    });

    // Launch via Welcome banner "Take 1-min tour" button
    await user.click(screen.getByRole('button', { name: /Take 1-min tour/i }));
    await waitFor(() => {
      expect(screen.getByText('Welcome to Tempo')).toBeInTheDocument();
    });
    expect(useUiStore.getState().activeNav).toBe('today');

    // Step 2: Quick Capture (today)
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Capture in seconds with Ctrl\+K/i)).toBeInTheDocument();
    });
    expect(useUiStore.getState().activeNav).toBe('today');

    // Step 3: Inbox
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => {
      expect(screen.getByText(/One Activity, many views/i)).toBeInTheDocument();
    });
    expect(useUiStore.getState().activeNav).toBe('inbox');

    // Step 4: Calendar Availability Mode
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => {
      expect(screen.getByText(/See your free time first/i)).toBeInTheDocument();
    });
    expect(useUiStore.getState().activeNav).toBe('calendar');
    expect(useUiStore.getState().calendarView).toBe('availability');

    // Step 5: Calendar Week Visuals
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Every commitment has a visual feel/i)).toBeInTheDocument();
    });
    expect(useUiStore.getState().calendarView).toBe('week');

    // Step 6: Projects
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Projects, Routines & Focus/i)).toBeInTheDocument();
    });
    expect(useUiStore.getState().activeNav).toBe('projects');

    // Step 7: Connections
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Connect Canvas, Gmail & Backups/i)).toBeInTheDocument();
    });
    expect(useUiStore.getState().activeNav).toBe('connections');

    // Finish tour -> persists tutorialCompleted: true in Dexie
    await user.click(screen.getByRole('button', { name: /^Finish$/i }));
    await waitFor(async () => {
      const prefs = await db.userPreferences.get('default');
      expect(prefs?.tutorialCompleted).toBe(true);
    });

    // Open Shortcuts & Visual Legend reference via sidebar button + switch tab
    await user.click(screen.getByRole('button', { name: /Guide & Tour/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Shortcuts/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Shortcuts/i }));
    await waitFor(() => {
      expect(screen.getByText(/Scheduling Visual Language/i)).toBeInTheDocument();
      expect(screen.getByText(/Open Quick Capture/i)).toBeInTheDocument();
    });
  }, 15000);

  it('opens How-To Guides, switches between operational topics, and launches target workspace via Go there & try it', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Guide & Tour/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^How-To$/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /^How-To$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Step-by-step walkthrough/i)).toBeInTheDocument();
      expect(screen.getByText(/Read the NOW & NEXT hero/i)).toBeInTheDocument();
      expect(screen.getByText(/Interactive demo/i)).toBeInTheDocument();
    });

    // Pause / Play toggle & beat switching on the animated demo
    await user.click(screen.getByRole('button', { name: /Pause demo/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Play demo/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Demo step 3/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/Protect any open pocket as personal rest/i).length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: /Quick Capture \(Ctrl\+K\)/i }));
    await waitFor(() => {
      expect(screen.getByText(/Syntax examples/i)).toBeInTheDocument();
      expect(screen.getByText(/Exercise between 4 PM and 8 PM tomorrow/i)).toBeInTheDocument();
    });

    const dialog = screen.getByRole('dialog', { name: /Tempo guide and keyboard shortcuts/i });
    await user.click(within(dialog).getByRole('button', { name: /Plan My Week/i }));
    await waitFor(() => {
      expect(screen.getByText(/Check the Workload Capacity Ledger/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Go there & try it/i }));
    await waitFor(() => {
      expect(useUiStore.getState().activeNav).toBe('plan');
      expect(useUiStore.getState().tutorialOpen).toBe(false);
    });
  }, 15000);
});
