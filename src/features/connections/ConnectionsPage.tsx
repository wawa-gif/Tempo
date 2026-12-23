import { useMemo, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import {
  AlertCircle,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  FileUp,
  GraduationCap,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  Plug,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useActivities, useExternalConnections, useIncomingDeadlines, useLifeSpaces, usePreferences } from '@/hooks/useLiveData';
import { db } from '@/services/database/db';
import { useUndoStore } from '@/stores/undoStore';
import { useUiStore } from '@/stores/uiStore';
import { cn, createId, formatDeadlineDisplay } from '@/lib/utils';
import type { ExternalConnection, ExternalProvider } from '@/types/domain';
import { PROVIDER_META, type DetectedExternalItem } from '@/services/integrations/types';
import { testCanvasConnection } from '@/services/integrations/canvasApiConnector';
import {
  DEFAULT_GMAIL_QUERY,
  clearCachedGmailToken,
  fetchGmailProfile,
  getCachedGmailToken,
  requestGmailAccessToken,
} from '@/services/integrations/gmailConnector';
import { extractDeadlinesFromRawText } from '@/services/integrations/emailDeadlineParser';
import { classifyIcsEvent } from '@/services/integrations/icsConnector';
import { parseIcsText } from '@/services/export/icsService';
import {
  approveAllPending,
  approveIncomingDeadline,
  deleteConnection,
  dismissIncomingDeadline,
  importDetectedItemsDirectly,
  syncConnection,
} from '@/services/integrations/syncEngine';
import { Button } from '@/components/ui/button';
import { Input, SelectNative, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SourceBadge } from '@/components/shared/SourceBadge';
import { EmptyState } from '@/components/shared/SharedComponents';

const OTHER_APP_PRESETS: {
  label: string;
  provider: ExternalProvider;
  hint: string;
}[] = [
  { label: 'Google Calendar', provider: 'google_calendar', hint: 'Settings → Integrate calendar → Secret address in iCal format' },
  { label: 'Outlook / Office 365', provider: 'outlook', hint: 'Settings → Calendar → Shared calendars → Publish a calendar (ICS)' },
  { label: 'Gradescope', provider: 'ics_feed', hint: 'Course page → Calendar Export → Copy iCal link' },
  { label: 'Blackboard / Moodle', provider: 'ics_feed', hint: 'Calendar → Export / External Calendar link (.ics)' },
  { label: 'Apple Calendar', provider: 'ics_feed', hint: 'Share calendar → Public Calendar URL (webcal://)' },
  { label: 'Todoist / Any ICS', provider: 'ics_feed', hint: 'Settings → Integrations → Calendar feed URL' },
];

export function ConnectionsPage() {
  const activities = useActivities();
  const connections = useExternalConnections();
  const incomingDeadlines = useIncomingDeadlines();
  const spaces = useLifeSpaces();
  const preferences = usePreferences();
  const pushToast = useUndoStore((s) => s.pushToast);
  const openInspector = useUiStore((s) => s.openInspector);

  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [expandedConnId, setExpandedConnId] = useState<string | null>(null);
  const [modalKind, setModalKind] = useState<'canvas' | 'gmail' | 'ics' | null>(null);
  const [canvasTab, setCanvasTab] = useState<'ics' | 'api'>('ics');

  // Canvas form state
  const [canvasName, setCanvasName] = useState('Canvas LMS');
  const [canvasSpaceId, setCanvasSpaceId] = useState('space_academic');
  const [canvasFeedUrl, setCanvasFeedUrl] = useState('');
  const [canvasBaseUrl, setCanvasBaseUrl] = useState('');
  const [canvasToken, setCanvasToken] = useState('');
  const [canvasProxyUrl, setCanvasProxyUrl] = useState('');
  const [canvasAutoImport, setCanvasAutoImport] = useState(true);
  const [canvasTesting, setCanvasTesting] = useState(false);
  const [canvasTestMsg, setCanvasTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Gmail form state
  const [gmailClientId, setGmailClientId] = useState('');
  const [gmailQuery, setGmailQuery] = useState(DEFAULT_GMAIL_QUERY);
  const [gmailSpaceId, setGmailSpaceId] = useState('space_academic');
  const [gmailAutoImport, setGmailAutoImport] = useState(false);
  const [gmailConnecting, setGmailConnecting] = useState(false);

  // Other ICS form state
  const [icsName, setIcsName] = useState('Google Calendar');
  const [icsProvider, setIcsProvider] = useState<ExternalProvider>('google_calendar');
  const [icsUrl, setIcsUrl] = useState('');
  const [icsProxyUrl, setIcsProxyUrl] = useState('');
  const [icsSpaceId, setIcsSpaceId] = useState('');
  const [icsAutoImport, setIcsAutoImport] = useState(true);

  // Instant Email / Syllabus / .eml / .ics scanner state
  const [scanText, setScanText] = useState('');
  const [scanSpaceId, setScanSpaceId] = useState('space_academic');
  const [scanBusy, setScanBusy] = useState(false);
  const [scanEdits, setScanEdits] = useState<
    Record<string, { title?: string; deadline?: string; include?: boolean }>
  >({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pendingItems = useMemo(
    () =>
      incomingDeadlines
        .filter((i) => i.status === 'pending')
        .sort((a, b) => (a.deadline ?? a.startTime ?? '').localeCompare(b.deadline ?? b.startTime ?? '')),
    [incomingDeadlines],
  );

  const liveConnections = useMemo(
    () => connections.filter((c) => c.provider !== 'email_paste' || c.config.feedUrl),
    [connections],
  );

  const scannedPreview: DetectedExternalItem[] = useMemo(
    () => (scanText.trim() ? extractDeadlinesFromRawText(scanText) : []),
    [scanText],
  );

  const existingTitleSet = useMemo(() => {
    const s = new Set<string>();
    for (const a of activities) {
      s.add(`${a.title.trim().toLowerCase()}|${(a.deadline ?? '').slice(0, 10)}`);
    }
    return s;
  }, [activities]);

  const effectiveScannedItems = useMemo(
    () =>
      scannedPreview
        .map((item) => {
          const edit = scanEdits[item.externalId];
          const title = edit?.title ?? item.title;
          const deadline = edit?.deadline !== undefined ? edit.deadline : item.deadline;
          const isDuplicate = existingTitleSet.has(
            `${title.trim().toLowerCase()}|${(deadline ?? '').slice(0, 10)}`,
          );
          const include = edit?.include ?? (!isDuplicate && item.confidence === 'high');
          return { item: { ...item, title, deadline }, isDuplicate, include };
        }),
    [scannedPreview, scanEdits, existingTitleSet],
  );

  const handleSync = async (conn: ExternalConnection) => {
    setSyncingId(conn.id);
    try {
      let gmailToken: string | undefined;
      if (conn.provider === 'gmail') {
        gmailToken = getCachedGmailToken() ?? undefined;
        if (!gmailToken && conn.config.gmailClientId) {
          gmailToken = await requestGmailAccessToken(conn.config.gmailClientId);
        }
      }
      const res = await syncConnection(conn.id, { gmailAccessToken: gmailToken });
      pushToast({
        message: `Synced ${conn.name}`,
        description: `${res.importedCount} added · ${res.updatedCount} updated · ${res.queuedCount} queued`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        message: `Sync failed for ${conn.name}`,
        description: err instanceof Error ? err.message : 'Check connection settings',
        tone: 'danger',
      });
    } finally {
      setSyncingId(null);
    }
  };

  const handleSaveCanvasIcs = async () => {
    const url = canvasFeedUrl.trim();
    if (!url) return;
    const now = new Date().toISOString();
    const id = createId('conn');
    const conn: ExternalConnection = {
      id,
      provider: 'canvas_ics',
      name: canvasName.trim() || 'Canvas LMS',
      enabled: true,
      spaceId: canvasSpaceId || undefined,
      autoImportDeadlines: canvasAutoImport,
      syncIntervalMinutes: 60,
      config: {
        feedUrl: url,
        customProxyUrl: canvasProxyUrl.trim() || undefined,
      },
      createdAt: now,
      updatedAt: now,
    };
    await db.externalConnections.put(conn);
    setModalKind(null);
    setCanvasFeedUrl('');
    setCanvasProxyUrl('');
    void handleSync(conn);
  };

  const handleTestCanvasApi = async () => {
    setCanvasTesting(true);
    setCanvasTestMsg(null);
    try {
      const profile = await testCanvasConnection(
        canvasBaseUrl,
        canvasToken,
        canvasProxyUrl.trim() || undefined,
      );
      setCanvasTestMsg({
        ok: true,
        text: `Connected as ${profile.name}${profile.primaryEmail ? ` (${profile.primaryEmail})` : ''}`,
      });
    } catch (err) {
      setCanvasTestMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not connect to Canvas',
      });
    } finally {
      setCanvasTesting(false);
    }
  };

  const handleSaveCanvasApi = async () => {
    if (!canvasBaseUrl.trim() || !canvasToken.trim()) return;
    const now = new Date().toISOString();
    const id = createId('conn');
    const conn: ExternalConnection = {
      id,
      provider: 'canvas_api',
      name: canvasName.trim() || 'Canvas LMS (API)',
      enabled: true,
      spaceId: canvasSpaceId || undefined,
      autoImportDeadlines: canvasAutoImport,
      syncIntervalMinutes: 60,
      config: {
        canvasBaseUrl: canvasBaseUrl.trim(),
        canvasToken: canvasToken.trim(),
        customProxyUrl: canvasProxyUrl.trim() || undefined,
      },
      createdAt: now,
      updatedAt: now,
    };
    await db.externalConnections.put(conn);
    setModalKind(null);
    setCanvasBaseUrl('');
    setCanvasToken('');
    setCanvasProxyUrl('');
    setCanvasTestMsg(null);
    void handleSync(conn);
  };

  const handleConnectGmail = async () => {
    if (!gmailClientId.trim()) return;
    setGmailConnecting(true);
    try {
      const token = await requestGmailAccessToken(gmailClientId.trim());
      const email = await fetchGmailProfile(token);
      const now = new Date().toISOString();
      const id = createId('conn');
      const conn: ExternalConnection = {
        id,
        provider: 'gmail',
        name: email ? `Gmail (${email})` : 'Gmail',
        enabled: true,
        spaceId: gmailSpaceId || undefined,
        autoImportDeadlines: gmailAutoImport,
        syncIntervalMinutes: 60,
        config: {
          gmailClientId: gmailClientId.trim(),
          gmailQuery: gmailQuery.trim() || DEFAULT_GMAIL_QUERY,
          gmailAccountEmail: email,
        },
        createdAt: now,
        updatedAt: now,
      };
      await db.externalConnections.put(conn);
      setModalKind(null);
      await handleSync(conn);
    } catch (err) {
      pushToast({
        message: 'Gmail connection failed',
        description: err instanceof Error ? err.message : 'Check your OAuth Client ID',
        tone: 'danger',
      });
    } finally {
      setGmailConnecting(false);
    }
  };

  const handleSaveIcs = async () => {
    if (!icsUrl.trim()) return;
    const now = new Date().toISOString();
    const id = createId('conn');
    const conn: ExternalConnection = {
      id,
      provider: icsProvider,
      name: icsName.trim() || PROVIDER_META[icsProvider].label,
      enabled: true,
      spaceId: icsSpaceId || undefined,
      autoImportDeadlines: icsAutoImport,
      syncIntervalMinutes: 60,
      config: {
        feedUrl: icsUrl.trim(),
        customProxyUrl: icsProxyUrl.trim() || undefined,
      },
      createdAt: now,
      updatedAt: now,
    };
    await db.externalConnections.put(conn);
    setModalKind(null);
    setIcsUrl('');
    setIcsProxyUrl('');
    void handleSync(conn);
  };

  const handleImportScanned = async (autoAdd: boolean) => {
    const chosen = effectiveScannedItems.filter((x) => x.include).map((x) => x.item);
    if (chosen.length === 0) return;
    setScanBusy(true);
    try {
      const res = await importDetectedItemsDirectly(chosen, {
        provider: 'email_paste',
        name: 'Email & Syllabus Scanner',
        spaceId: scanSpaceId || undefined,
        autoAdd,
      });
      setScanText('');
      setScanEdits({});
      pushToast({
        message: autoAdd
          ? `Added ${res.importedCount} deadline${res.importedCount === 1 ? '' : 's'} to Calendar`
          : `Queued ${res.queuedCount} item${res.queuedCount === 1 ? '' : 's'} for review`,
        description: res.updatedCount > 0 ? `${res.updatedCount} existing updated` : undefined,
        tone: 'success',
      });
    } finally {
      setScanBusy(false);
    }
  };

  const handleFileDrop = async (file: File) => {
    const content = await file.text();
    if (file.name.toLowerCase().endsWith('.ics') || content.includes('BEGIN:VCALENDAR')) {
      const parsed = parseIcsText(content);
      const isCanvas = content.toLowerCase().includes('canvas') || content.toLowerCase().includes('instructure');
      const classified = parsed.map((ev) => classifyIcsEvent(ev, isCanvas ? 'canvas_ics' : 'ics_feed'));
      const res = await importDetectedItemsDirectly(classified, {
        provider: isCanvas ? 'canvas_ics' : 'ics_feed',
        name: file.name,
        spaceId: scanSpaceId || undefined,
        autoAdd: true,
      });
      pushToast({
        message: `Imported ${file.name}`,
        description: `${res.importedCount} added · ${res.updatedCount} updated`,
        tone: 'success',
      });
    } else {
      setScanText(content);
      pushToast({
        message: `Loaded ${file.name} into scanner`,
        description: 'Review detected deadlines below.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink-strong)]">
          Connections
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Bring deadlines from Canvas, Gmail, Google Calendar, Outlook, and other apps directly into Tempo’s Calendar and Upcoming Deadlines—locally and without duplicate records.
        </p>
      </header>

      {/* Pending Deadlines Review Queue */}
      {pendingItems.length > 0 && (
        <section className="tempo-card border-[var(--accent)] p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
                <CalendarPlus className="h-4 w-4 text-[var(--accent-strong)]" />
                Detected Deadlines Awaiting Review ({pendingItems.length})
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Approve items to pin them onto your Calendar and Today’s Upcoming Deadlines.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                const count = await approveAllPending();
                pushToast({ message: `Added ${count} deadlines to Calendar`, tone: 'success' });
              }}
            >
              <Check className="h-3.5 w-3.5" />
              Add all to Calendar
            </Button>
          </div>

          <div className="space-y-2">
            {pendingItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SourceBadge provider={item.provider} courseName={item.courseName} />
                    <Badge
                      variant={
                        item.confidence === 'high'
                          ? 'success'
                          : item.confidence === 'medium'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {item.confidence} confidence
                    </Badge>
                  </div>
                  <p className="text-sm font-semibold text-[var(--ink-strong)]">{item.title}</p>
                  {item.deadline && (
                    <p className="text-xs font-medium text-[var(--warning)] tabular-nums">
                      Due: {formatDeadlineDisplay(item.deadline, item.deadlineHasTime, preferences.timeFormat)}
                    </p>
                  )}
                  {item.matchedSnippet && (
                    <p className="text-[11px] text-[var(--muted)] line-clamp-2 italic">
                      “{item.matchedSnippet}”
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.externalUrl && (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open original source"
                      className="rounded-[var(--radius-xs)] p-1.5 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void dismissIncomingDeadline(item.id)}
                  >
                    <X className="h-3.5 w-3.5" />
                    Dismiss
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      const actId = await approveIncomingDeadline(item.id);
                      pushToast({ message: `Added "${item.title}" to Calendar`, tone: 'success' });
                      if (actId) openInspector({ kind: 'activity', id: actId });
                    }}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Connect New App Catalog */}
      <section className="space-y-3">
        <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--muted)]">
          Connect an application
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Canvas Card */}
          <button
            onClick={() => setModalKind('canvas')}
            className="group tempo-card p-5 text-left flex flex-col gap-3 hover:border-[var(--accent)] hover:shadow-[var(--shadow-sm)] transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)]"
                style={{ backgroundColor: 'rgba(199, 75, 62, 0.14)', color: '#C74B3E' }}
              >
                <GraduationCap className="h-5 w-5" />
              </div>
              <Badge variant="accent">Recommended</Badge>
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[var(--ink-strong)] group-hover:text-[var(--accent-strong)]">
                Canvas LMS
              </h3>
              <p className="text-xs text-[var(--muted)] mt-1">
                Sync assignment & exam due dates automatically via Canvas Calendar Feed (.ics) or API Token.
              </p>
            </div>
          </button>

          {/* Gmail Card */}
          <button
            onClick={() => setModalKind('gmail')}
            className="group tempo-card p-5 text-left flex flex-col gap-3 hover:border-[var(--accent)] hover:shadow-[var(--shadow-sm)] transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)]"
                style={{ backgroundColor: 'rgba(66, 133, 244, 0.14)', color: '#4285F4' }}
              >
                <Mail className="h-5 w-5" />
              </div>
              <Badge variant="neutral">Read-only OAuth</Badge>
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[var(--ink-strong)] group-hover:text-[var(--accent-strong)]">
                Gmail
              </h3>
              <p className="text-xs text-[var(--muted)] mt-1">
                Scan emails locally for due dates, exams, and Canvas/Gradescope notifications before adding to Calendar.
              </p>
            </div>
          </button>

          {/* Other Apps Card */}
          <button
            onClick={() => setModalKind('ics')}
            className="group tempo-card p-5 text-left flex flex-col gap-3 hover:border-[var(--accent)] hover:shadow-[var(--shadow-sm)] transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)]"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }}
              >
                <Link2 className="h-5 w-5" />
              </div>
              <Badge variant="neutral">Universal ICS</Badge>
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[var(--ink-strong)] group-hover:text-[var(--accent-strong)]">
                Other Apps
              </h3>
              <p className="text-xs text-[var(--muted)] mt-1">
                Google Calendar, Outlook, Apple Calendar, Gradescope, Blackboard, Moodle, Todoist, or any .ics feed.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Instant Email / Syllabus / .eml / .ics Scanner (zero setup!) */}
      <section data-tour="connections-scanner" className="tempo-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-2">
              <ClipboardPaste className="h-4 w-4 text-[var(--accent-strong)]" />
              Instant Email, Syllabus & .ics Scanner
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Works immediately with zero OAuth or tokens. Paste a professor email, Canvas announcement, syllabus list, or drop an .eml or .ics file.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
            <FileUp className="h-3.5 w-3.5" />
            Upload .ics / .eml
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".ics,.eml,.txt,text/calendar,text/plain,message/rfc822"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileDrop(f);
              e.target.value = '';
            }}
          />
        </div>

        <Textarea
          value={scanText}
          onChange={(e) => setScanText(e.target.value)}
          placeholder={`Paste text here, e.g.:\n[CS 301] Problem Set 4 is due Friday at 11:59 PM\nMidterm Exam - Next Wednesday at 2:00 PM\nSubmit Research Paper outline by May 15`}
          className="min-h-[110px] text-sm"
          aria-label="Email or syllabus text to scan"
        />

        {scannedPreview.length > 0 && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-strong)]">
                Found {scannedPreview.length} deadline{scannedPreview.length === 1 ? '' : 's'}
              </span>
              <div className="flex items-center gap-2">
                <SelectNative
                  value={scanSpaceId}
                  onChange={(e) => setScanSpaceId(e.target.value)}
                  className="h-7 w-40 text-xs"
                  aria-label="Life space for imported deadlines"
                >
                  <option value="">No Life Space</option>
                  {spaces.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </SelectNative>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={scanBusy}
                  onClick={() => void handleImportScanned(false)}
                >
                  Queue for review
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  className="h-7 text-xs"
                  disabled={scanBusy}
                  onClick={() => void handleImportScanned(true)}
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Connect to Calendar
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              {effectiveScannedItems.map(({ item, isDuplicate, include }) => {
                const isUncertain = item.confidence !== 'high' || !item.deadline;
                return (
                  <div
                    key={item.externalId}
                    className={cn(
                      'flex flex-col gap-2 rounded-[var(--radius-sm)] border bg-[var(--surface)] px-3 py-2.5 text-xs',
                      isUncertain ? 'border-[var(--warning)]/50' : 'border-[var(--border)]',
                      !include && 'opacity-65',
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="checkbox"
                        checked={include}
                        onChange={(e) =>
                          setScanEdits((prev) => ({
                            ...prev,
                            [item.externalId]: {
                              ...prev[item.externalId],
                              include: e.target.checked,
                            },
                          }))
                        }
                        aria-label={`Include ${item.title}`}
                        className="h-3.5 w-3.5 accent-[var(--accent)] cursor-pointer"
                      />
                      <Input
                        value={item.title}
                        onChange={(e) =>
                          setScanEdits((prev) => ({
                            ...prev,
                            [item.externalId]: {
                              ...prev[item.externalId],
                              title: e.target.value,
                            },
                          }))
                        }
                        className="h-7 flex-1 min-w-[160px] text-xs font-semibold"
                        aria-label="Edit extracted title"
                      />
                      <Input
                        type="date"
                        value={(item.deadline ?? '').slice(0, 10)}
                        onChange={(e) =>
                          setScanEdits((prev) => ({
                            ...prev,
                            [item.externalId]: {
                              ...prev[item.externalId],
                              deadline: e.target.value,
                            },
                          }))
                        }
                        className="h-7 w-36 text-xs tabular-nums"
                        aria-label="Edit extracted date"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pl-5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={item.confidence === 'high' ? 'success' : 'warning'}>
                          {isUncertain ? 'Needs review' : 'High confidence'}
                        </Badge>
                        {isDuplicate && <Badge variant="neutral">Possible duplicate</Badge>}
                        {item.courseName && (
                          <span className="text-[11px] text-[var(--muted)]">[{item.courseName}]</span>
                        )}
                      </div>
                      <span className="text-[11px] text-[var(--muted)] tabular-nums">
                        {formatDeadlineDisplay(item.deadline, item.deadlineHasTime, preferences.timeFormat)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Active Connected Apps */}
      <section className="space-y-3">
        <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--muted)]">
          Connected accounts & feeds ({liveConnections.length})
        </h2>

        {liveConnections.length === 0 ? (
          <EmptyState
            icon={Plug}
            title="No live feeds connected yet"
            description="Choose Canvas LMS, Gmail, or another app above to automatically sync deadlines straight onto your calendar."
          />
        ) : (
          <div className="space-y-3">
            {liveConnections.map((conn) => {
              const meta = PROVIDER_META[conn.provider];
              const isSyncing = syncingId === conn.id;
              const connItems = incomingDeadlines
                .filter((i) => i.connectionId === conn.id && i.status === 'imported')
                .sort((a, b) => (a.deadline ?? a.startTime ?? '').localeCompare(b.deadline ?? b.startTime ?? ''));
              const latestItemDate = connItems.reduce<number>((max, it) => {
                const raw = it.deadline ?? it.startTime;
                const ms = raw ? new Date(raw).getTime() : 0;
                return Number.isFinite(ms) && ms > max ? ms : max;
              }, 0);
              const showCanvasWindowTip =
                conn.provider === 'canvas_ics' &&
                connItems.length > 0 &&
                latestItemDate > 0 &&
                latestItemDate - Date.now() < 35 * 24 * 60 * 60 * 1000;
              const isExpanded = expandedConnId === conn.id;

              return (
                <div key={conn.id} className="tempo-card p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <h3 className="font-display text-base font-bold text-[var(--ink-strong)] truncate">
                          {conn.name}
                        </h3>
                        <SourceBadge provider={conn.provider} />
                      </div>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {conn.lastSyncedAt
                          ? `Last synced ${formatDistanceToNow(new Date(conn.lastSyncedAt), { addSuffix: true })}`
                          : 'Not synced yet'}
                        {conn.lastSyncSummary ? ` · ${conn.lastSyncSummary}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="soft"
                        disabled={isSyncing}
                        onClick={() => void handleSync(conn)}
                      >
                        {isSyncing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        {conn.provider === 'gmail' && !getCachedGmailToken()
                          ? 'Sign in & Sync'
                          : 'Sync now'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Disconnect ${conn.name}`}
                        onClick={async () => {
                          if (conn.provider === 'gmail') clearCachedGmailToken();
                          await deleteConnection(conn.id, false);
                          pushToast({ message: `Disconnected ${conn.name} (existing deadlines kept)` });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                      </Button>
                    </div>
                  </div>

                  {conn.lastError && (
                    <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{conn.lastError}</span>
                    </div>
                  )}

                  {showCanvasWindowTip && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--warning)_35%,transparent)] bg-[var(--warning-soft)] px-3 py-2 text-xs text-[var(--ink)]">
                      <span className="flex-1 min-w-[220px]">
                        Canvas only returned items within ~35 days. Canvas .ics feeds only export checked calendars & published due dates (30d past to 366d ahead, max 1,000 items). For full-semester assignments, connect using a <strong>Canvas API Token</strong>.
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs bg-[var(--surface)]"
                        onClick={() => {
                          setCanvasTab('api');
                          setModalKind('canvas');
                        }}
                      >
                        Switch to API Token
                      </Button>
                    </div>
                  )}

                  {connItems.length > 0 && (
                    <div className="space-y-2">
                      <button
                        onClick={() => setExpandedConnId(isExpanded ? null : conn.id)}
                        className="text-xs font-semibold text-[var(--accent-strong)] hover:underline cursor-pointer"
                      >
                        {isExpanded ? 'Hide' : 'View'} synced items ({connItems.length})
                      </button>
                      {isExpanded && (
                        <div className="max-h-56 overflow-y-auto tempo-scroll space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-2">
                          {connItems.map((it) => (
                            <button
                              key={it.id}
                              onClick={() =>
                                it.linkedActivityId &&
                                openInspector({ kind: 'activity', id: it.linkedActivityId })
                              }
                              className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-xs)] bg-[var(--surface)] px-2.5 py-1.5 text-left text-xs hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                            >
                              <span className="truncate font-medium text-[var(--ink-strong)]">
                                {it.title}
                                {it.courseName && (
                                  <span className="ml-1.5 text-[var(--muted)] font-normal">
                                    [{it.courseName}]
                                  </span>
                                )}
                              </span>
                              <span className="shrink-0 tabular-nums text-[11px] text-[var(--muted)]">
                                {formatDeadlineDisplay(
                                  it.deadline ?? it.startTime,
                                  it.kind === 'deadline' ? it.deadlineHasTime : true,
                                  preferences.timeFormat,
                                )}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)] text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[var(--muted)]">Target Space</span>
                      <SelectNative
                        value={conn.spaceId ?? ''}
                        onChange={(e) =>
                          void db.externalConnections.update(conn.id, {
                            spaceId: e.target.value || undefined,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className="h-7 w-40 text-xs"
                      >
                        <option value="">None</option>
                        {spaces.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.name}
                          </option>
                        ))}
                      </SelectNative>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Switch
                        checked={conn.autoImportDeadlines}
                        onCheckedChange={(v) =>
                          void db.externalConnections.update(conn.id, {
                            autoImportDeadlines: v,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                      />
                      <span className="text-[var(--ink)]">Auto-add deadlines to Calendar</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Canvas Setup Dialog */}
      <Dialog open={modalKind === 'canvas'} onOpenChange={(o) => !o && setModalKind(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-[#C74B3E]" />
              Connect Canvas LMS
            </DialogTitle>
            <DialogDescription>
              Choose the zero-token Calendar Feed (recommended) or a personal API token for richer assignment metadata.
            </DialogDescription>
          </DialogHeader>

          <Tabs value={canvasTab} onValueChange={(v) => setCanvasTab(v as 'ics' | 'api')} className="space-y-4">
            <TabsList className="w-full grid grid-cols-2">
              <TabsTrigger value="ics">Calendar Feed (.ics)</TabsTrigger>
              <TabsTrigger value="api">API Token</TabsTrigger>
            </TabsList>

            <TabsContent value="ics" className="space-y-3">
              <ol className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--ink)] space-y-1 list-decimal list-inside">
                <li>Open <strong>Canvas → Calendar</strong>.</li>
                <li>Click <strong>Calendar Feed</strong> (bottom right sidebar).</li>
                <li>Copy the <code>https://… .ics</code> URL and paste it below.</li>
              </ol>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Display name</span>
                <Input value={canvasName} onChange={(e) => setCanvasName(e.target.value)} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Canvas Calendar Feed URL</span>
                <Input
                  placeholder="https://school.instructure.com/feeds/calendars/user_..."
                  value={canvasFeedUrl}
                  onChange={(e) => setCanvasFeedUrl(e.target.value)}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[var(--muted)]">Life Space</span>
                  <SelectNative value={canvasSpaceId} onChange={(e) => setCanvasSpaceId(e.target.value)}>
                    <option value="">None</option>
                    {spaces.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name}
                      </option>
                    ))}
                  </SelectNative>
                </label>
                <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] px-3 py-2 self-end">
                  <span className="text-xs">Auto-add</span>
                  <Switch checked={canvasAutoImport} onCheckedChange={setCanvasAutoImport} />
                </div>
              </div>
              <details className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
                <summary className="cursor-pointer font-medium text-[var(--muted)]">
                  Advanced: Custom CORS Proxy URL (optional, for static hosting)
                </summary>
                <div className="pt-2 space-y-1">
                  <Input
                    placeholder="https://your-proxy.workers.dev/fetch"
                    value={canvasProxyUrl}
                    onChange={(e) => setCanvasProxyUrl(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <p className="text-[11px] text-[var(--muted)]">
                    Not needed locally (npm run dev / preview). Only needed if hosting statically on GitHub Pages without uploading .ics files.
                  </p>
                </div>
              </details>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setModalKind(null)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!canvasFeedUrl.trim()}
                  onClick={() => void handleSaveCanvasIcs()}
                >
                  Connect & Sync
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="api" className="space-y-3">
              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--ink)] flex items-start gap-2">
                <KeyRound className="h-4 w-4 shrink-0 text-[var(--accent-strong)] mt-0.5" />
                <span>
                  Generate a token under <strong>Canvas → Account → Settings → Approved Integrations → + New Access Token</strong>. Stored locally in your browser only and omitted from JSON backups.
                </span>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">School Canvas URL</span>
                <Input
                  placeholder="https://yourschool.instructure.com"
                  value={canvasBaseUrl}
                  onChange={(e) => setCanvasBaseUrl(e.target.value)}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Personal Access Token</span>
                <Input
                  type="password"
                  placeholder="Paste token..."
                  value={canvasToken}
                  onChange={(e) => setCanvasToken(e.target.value)}
                />
              </label>
              <details className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
                <summary className="cursor-pointer font-medium text-[var(--muted)]">
                  Advanced: Custom CORS Proxy URL (optional, for static hosting)
                </summary>
                <div className="pt-2 space-y-1">
                  <Input
                    placeholder="https://your-proxy.workers.dev/fetch"
                    value={canvasProxyUrl}
                    onChange={(e) => setCanvasProxyUrl(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <p className="text-[11px] text-[var(--muted)]">
                    Not needed locally (npm run dev / preview). Only needed when hosted on GitHub Pages.
                  </p>
                </div>
              </details>
              {canvasTestMsg && (
                <p
                  className={`text-xs flex items-center gap-1.5 ${
                    canvasTestMsg.ok ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                  }`}
                >
                  {canvasTestMsg.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5" />
                  )}
                  {canvasTestMsg.text}
                </p>
              )}
              <div className="flex items-center justify-between pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={canvasTesting || !canvasBaseUrl.trim() || !canvasToken.trim()}
                  onClick={() => void handleTestCanvasApi()}
                >
                  {canvasTesting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Test connection
                </Button>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setModalKind(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!canvasBaseUrl.trim() || !canvasToken.trim()}
                    onClick={() => void handleSaveCanvasApi()}
                  >
                    Connect & Sync
                  </Button>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Gmail Setup Dialog */}
      <Dialog open={modalKind === 'gmail'} onOpenChange={(o) => !o && setModalKind(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-[#4285F4]" />
              Connect Gmail (Read-Only)
            </DialogTitle>
            <DialogDescription>
              Uses Google Identity Services directly from your browser with <code>gmail.readonly</code> scope. Tokens live only in session memory.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <details className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs">
              <summary className="cursor-pointer font-semibold text-[var(--ink-strong)]">
                How to get a free Google OAuth Client ID (one-time setup)
              </summary>
              <ol className="mt-2 space-y-1 list-decimal list-inside text-[var(--muted)]">
                <li>Open Google Cloud Console and create a project.</li>
                <li>Enable the <strong>Gmail API</strong>.</li>
                <li>Create an <strong>OAuth 2.0 Client ID → Web application</strong>.</li>
                <li>Add your origin (e.g., <code>http://localhost:5173</code> or <code>http://127.0.0.1:4173</code>) to Authorized JavaScript origins.</li>
              </ol>
            </details>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--muted)]">Google OAuth Client ID</span>
              <Input
                placeholder="123456789-xxxx.apps.googleusercontent.com"
                value={gmailClientId}
                onChange={(e) => setGmailClientId(e.target.value)}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--muted)]">Gmail Search Filter</span>
              <Input value={gmailQuery} onChange={(e) => setGmailQuery(e.target.value)} />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Life Space</span>
                <SelectNative value={gmailSpaceId} onChange={(e) => setGmailSpaceId(e.target.value)}>
                  <option value="">None</option>
                  {spaces.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </SelectNative>
              </label>
              <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] px-3 py-2 self-end">
                <span className="text-xs">Auto-add (skip review)</span>
                <Switch checked={gmailAutoImport} onCheckedChange={setGmailAutoImport} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setModalKind(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={gmailConnecting || !gmailClientId.trim()}
                onClick={() => void handleConnectGmail()}
              >
                {gmailConnecting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Sign in & Scan Gmail
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Other Apps (ICS) Dialog */}
      <Dialog open={modalKind === 'ics'} onOpenChange={(o) => !o && setModalKind(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Link2 className="h-5 w-5 text-[var(--accent-strong)]" />
              Connect Any Calendar / App Feed (.ics)
            </DialogTitle>
            <DialogDescription>
              Pick a preset below to see where to copy the calendar feed URL.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {OTHER_APP_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  onClick={() => {
                    setIcsName(preset.label);
                    setIcsProvider(preset.provider);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    icsName === preset.label
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--muted)]">
              {OTHER_APP_PRESETS.find((p) => p.label === icsName)?.hint}
            </p>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--muted)]">Connection name</span>
              <Input value={icsName} onChange={(e) => setIcsName(e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--muted)]">ICS / webcal URL</span>
              <Input
                placeholder="https://... or webcal://..."
                value={icsUrl}
                onChange={(e) => setIcsUrl(e.target.value)}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Life Space</span>
                <SelectNative value={icsSpaceId} onChange={(e) => setIcsSpaceId(e.target.value)}>
                  <option value="">None</option>
                  {spaces.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </SelectNative>
              </label>
              <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] px-3 py-2 self-end">
                <span className="text-xs">Auto-add</span>
                <Switch checked={icsAutoImport} onCheckedChange={setIcsAutoImport} />
              </div>
            </div>
            <details className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
              <summary className="cursor-pointer font-medium text-[var(--muted)]">
                Advanced: Custom CORS Proxy URL (optional, for static hosting)
              </summary>
              <div className="pt-2 space-y-1">
                <Input
                  placeholder="https://your-proxy.workers.dev/fetch"
                  value={icsProxyUrl}
                  onChange={(e) => setIcsProxyUrl(e.target.value)}
                  className="h-8 text-xs"
                />
                <p className="text-[11px] text-[var(--muted)]">
                  Not needed locally (`npm run dev` / `preview`). Only needed when hosted on GitHub Pages.
                </p>
              </div>
            </details>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setModalKind(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!icsUrl.trim()}
                onClick={() => void handleSaveIcs()}
              >
                Connect & Sync
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
