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
});
