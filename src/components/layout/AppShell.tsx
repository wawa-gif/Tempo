import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { usePreferences } from '@/hooks/useLiveData';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useUiStore } from '@/stores/uiStore';
import { DesktopSidebar } from './DesktopSidebar';
import { MobileNav } from './MobileNav';
import { InspectorPanel } from './InspectorPanel';
import { UndoToastHost } from '@/components/shared/SharedComponents';
import { QuickCaptureDialog } from '@/features/quick-capture/QuickCaptureDialog';
import { QuickCompleteModal } from '@/features/activities/QuickCompleteModal';
import { LifeSpaceManagerModal } from '@/features/life-spaces/LifeSpaceManagerModal';
import { FocusTimerBar } from '@/features/focus/FocusTimerBar';
import { FindTimeDrawer } from '@/features/calendar/FindTimeDrawer';
import { TutorialOverlay } from '@/features/tutorial/TutorialOverlay';
import { AssignmentPrepModal } from '@/features/academic/AssignmentPrepModal';
import { ReminderHost } from '@/features/notifications/ReminderHost';
import { useBackgroundAutoSync } from '@/services/integrations/syncEngine';
import { applyThemeToDocument } from '@/services/theme/themeService';

export function AppShell({ children }: { children: React.ReactNode }) {
  const preferences = usePreferences();
  const activeSpaceIds = useUiStore((s) => s.activeSpaceIds);
  const clearSpaceFilters = useUiStore((s) => s.clearSpaceFilters);

  useKeyboardShortcuts();
  useBackgroundAutoSync();

  // Sync theme (built-in or custom), accent, density, font scale, and reduced-motion
  useEffect(() => {
    applyThemeToDocument(preferences);
  }, [
    preferences.theme,
    preferences.accentColor,
    preferences.customThemes,
    preferences.activeCustomThemeId,
    preferences.informationDensity,
    preferences.fontScale,
    preferences.reducedMotion,
  ]);

  return (
    <MotionConfig reducedMotion={preferences.reducedMotion ? 'always' : 'user'}>
      <TooltipProvider delayDuration={300}>
        <div className="flex min-h-dvh w-full bg-[var(--bg)] text-[var(--ink)]">
          <DesktopSidebar />

          <div className="flex min-w-0 flex-1 flex-col">
            {/* Active Life Space Filter Ribbon */}
            {activeSpaceIds.length > 0 && (
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--accent-soft)] px-4 md:px-6 py-1.5 text-xs text-[var(--accent-strong)]">
                <span className="font-medium">
                  Filtering view by {activeSpaceIds.length} Life Space
                  {activeSpaceIds.length > 1 ? 's' : ''}
                </span>
                <button
                  onClick={clearSpaceFilters}
                  className="font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer"
                >
                  Show all spaces
                </button>
              </div>
            )}

            <main className="flex-1 min-w-0 pb-24 md:pb-8">{children}</main>
          </div>

          <InspectorPanel />
        </div>

        <MobileNav />
        <QuickCaptureDialog />
        <QuickCompleteModal />
        <FindTimeDrawer />
        <AssignmentPrepModal />
        <ReminderHost />
        <TutorialOverlay />
        <LifeSpaceManagerModal />
        <FocusTimerBar />
        <UndoToastHost />
      </TooltipProvider>
    </MotionConfig>
  );
}
