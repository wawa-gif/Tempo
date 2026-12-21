import { create } from 'zustand';
import type { CalendarViewMode, NavSection, SchedulingType } from '@/types/domain';
import { toDateKey } from '@/lib/utils';

export interface InspectorTarget {
  kind: 'activity' | 'project' | 'routine';
  id: string;
  sessionId?: string;
  recurrenceInstanceDate?: string;
}

export interface QuickCapturePrefill {
  raw?: string;
  title?: string;
  date?: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  estimatedDuration?: number;
  spaceId?: string;
  projectId?: string;
  schedulingType?: SchedulingType;
}

interface UiState {
  activeNav: NavSection;
  activeSpaceIds: string[];
  activeCategoryIds: string[];
  calendarView: CalendarViewMode;
  calendarDateKey: string;
  selectedProjectId: string | null;
  inspector: InspectorTarget | null;
  quickCaptureOpen: boolean;
  quickCapturePrefill: QuickCapturePrefill | null;
  findTimeOpen: boolean;
  findTimeActivityId: string | null;
  spaceManagerOpen: boolean;
  mobileMoreOpen: boolean;
  inboxTrayOpen: boolean;
  collapseSleepingHours: boolean;

  setActiveNav: (nav: NavSection) => void;
  toggleSpaceFilter: (spaceId: string) => void;
  clearSpaceFilters: () => void;
  setSpaceFilters: (ids: string[]) => void;
  toggleCategoryFilter: (catId: string) => void;
  setCalendarView: (view: CalendarViewMode) => void;
  setCalendarDate: (date: Date) => void;
  setCalendarDateKey: (dateKey: string) => void;
  setSelectedProjectId: (id: string | null) => void;
  openInspector: (target: InspectorTarget) => void;
  closeInspector: () => void;
  openQuickCapture: (prefill?: QuickCapturePrefill) => void;
  closeQuickCapture: () => void;
  openFindTime: (activityId?: string | null) => void;
  closeFindTime: () => void;
  setSpaceManagerOpen: (open: boolean) => void;
  setMobileMoreOpen: (open: boolean) => void;
  setInboxTrayOpen: (open: boolean) => void;
  setCollapseSleepingHours: (collapse: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeNav: 'today',
  activeSpaceIds: [],
  activeCategoryIds: [],
  calendarView: 'week',
  calendarDateKey: toDateKey(new Date()),
  selectedProjectId: null,
  inspector: null,
  quickCaptureOpen: false,
  quickCapturePrefill: null,
  findTimeOpen: false,
  findTimeActivityId: null,
  spaceManagerOpen: false,
  mobileMoreOpen: false,
  inboxTrayOpen: false,
  collapseSleepingHours: true,

  setActiveNav: (activeNav) => set({ activeNav, mobileMoreOpen: false }),
  toggleSpaceFilter: (spaceId) =>
    set((s) => ({
      activeSpaceIds: s.activeSpaceIds.includes(spaceId)
        ? s.activeSpaceIds.filter((id) => id !== spaceId)
        : [...s.activeSpaceIds, spaceId],
    })),
  clearSpaceFilters: () => set({ activeSpaceIds: [], activeCategoryIds: [] }),
  setSpaceFilters: (activeSpaceIds) => set({ activeSpaceIds }),
  toggleCategoryFilter: (catId) =>
    set((s) => ({
      activeCategoryIds: s.activeCategoryIds.includes(catId)
        ? s.activeCategoryIds.filter((id) => id !== catId)
        : [...s.activeCategoryIds, catId],
    })),
  setCalendarView: (calendarView) => set({ calendarView }),
  setCalendarDate: (date) => set({ calendarDateKey: toDateKey(date) }),
  setCalendarDateKey: (calendarDateKey) => set({ calendarDateKey }),
  setSelectedProjectId: (selectedProjectId) => set({ selectedProjectId }),
  openInspector: (inspector) => set({ inspector }),
  closeInspector: () => set({ inspector: null }),
  openQuickCapture: (prefill) =>
    set({ quickCaptureOpen: true, quickCapturePrefill: prefill ?? null }),
  closeQuickCapture: () => set({ quickCaptureOpen: false, quickCapturePrefill: null }),
  openFindTime: (activityId = null) => set({ findTimeOpen: true, findTimeActivityId: activityId }),
  closeFindTime: () => set({ findTimeOpen: false, findTimeActivityId: null }),
  setSpaceManagerOpen: (spaceManagerOpen) => set({ spaceManagerOpen }),
  setMobileMoreOpen: (mobileMoreOpen) => set({ mobileMoreOpen }),
  setInboxTrayOpen: (inboxTrayOpen) => set({ inboxTrayOpen }),
  setCollapseSleepingHours: (collapseSleepingHours) => set({ collapseSleepingHours }),
}));
