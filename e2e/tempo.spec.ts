import { expect, test } from '@playwright/test';

test.describe('Tempo E2E Acceptance Scenarios', () => {
  test('Quick Capture creates timed & unscheduled activities and persists across reload', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Open Quick Capture with Ctrl+K
    await page.keyboard.press('Control+k');
    const input = page.getByLabel('Quick capture input');
    await expect(input).toBeVisible();
    await input.fill('Study algorithms tomorrow at 2 PM for 2 hours');
    await expect(page.getByText(/Parsed preview/i)).toBeVisible();
    await page.getByRole('button', { name: /Add to Calendar/i }).click();

    // Open Quick Capture again for unscheduled item
    await page.keyboard.press('Control+k');
    await input.fill('Learn Kotlin');
    await page.getByRole('button', { name: /Save to Inbox/i }).click();

    // Navigate to Inbox & verify
    await page.getByRole('button', { name: /Inbox/i }).first().click();
    await expect(page.getByText('Learn Kotlin')).toBeVisible();

    // Reload browser and confirm persistence
    await page.reload();
    await page.getByRole('button', { name: /Inbox/i }).first().click();
    await expect(page.getByText('Learn Kotlin')).toBeVisible();
  });

  test('Loads sample student week and switches Calendar views including Availability & Workload', async ({ page }) => {
    await page.goto('/');
    const loadBtn = page.getByRole('button', { name: /Load sample week/i });
    if (await loadBtn.isVisible()) {
      await loadBtn.click();
    }

    await page.getByRole('button', { name: /Calendar/i }).first().click();
    await expect(page.getByRole('tab', { name: 'Availability' })).toBeVisible();
    await page.getByRole('tab', { name: 'Availability' }).click();
    await expect(page.getByText(/Availability Mode/i)).toBeVisible();

    await page.getByRole('tab', { name: 'Workload' }).click();
    await expect(page.getByText(/Daily Load vs Planning Capacity/i)).toBeVisible();
  });

  test('Tempo 2.0: Today decision actions, Plan My Week, Academic Hub, Capacity Month & Horizontal Timeline', async ({ page }) => {
    await page.goto('/');
    const loadBtn = page.getByRole('button', { name: /Load sample week/i });
    if (await loadBtn.isVisible()) {
      await loadBtn.click();
    }

    // Today: What can I do right now? & Daily Closure
    await page.getByRole('button', { name: /What can I do right now\?/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /done for today/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');

    // Plan My Week workspace + capacity ledger
    await page.getByRole('button', { name: /^Plan Week/i }).first().click();
    await expect(page.getByRole('heading', { name: /Plan My Week/i })).toBeVisible();
    await expect(page.getByLabel('Workload capacity ledger')).toBeVisible();

    // Academic Hub
    await page.getByRole('button', { name: /^Academic/i }).first().click();
    await expect(page.getByText(/Academic Hub/i)).toBeVisible();

    // Calendar: Horizontal Timeline & Capacity Month
    await page.getByRole('button', { name: /^Calendar/i }).first().click();
    await page.getByRole('tab', { name: 'Timeline' }).click();
    await expect(page.getByText(/Compare daily open capacity horizontally/i)).toBeVisible();

    await page.getByRole('tab', { name: 'Month' }).click();
    await page.getByRole('button', { name: /^Capacity$/i }).click();
    await expect(page.getByText(/Shows usable open time per day/i)).toBeVisible();
  });

  test('Tempo 2.0: mobile navigation exposes Plan Week & Academic Hub without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    await page.getByRole('button', { name: /^More$/i }).click();
    await expect(page.getByRole('button', { name: /Plan Week/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Academic Hub/i })).toBeVisible();
  });
});
