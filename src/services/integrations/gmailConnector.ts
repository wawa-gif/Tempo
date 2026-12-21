import type { ExternalConnection } from '@/types/domain';
import { extractDeadlinesFromEmail } from './emailDeadlineParser';
import type { DetectedExternalItem } from './types';

export const DEFAULT_GMAIL_QUERY =
  '(due OR deadline OR assignment OR submit OR exam OR midterm OR quiz OR Canvas OR Gradescope) newer_than:30d';

const TOKEN_STORAGE_KEY = 'tempo_gmail_oauth_token';
const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (err: { message?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  }
}

export function getCachedGmailToken(): string | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    if (parsed.accessToken && parsed.expiresAt > Date.now() + 30_000) {
      return parsed.accessToken;
    }
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export function clearCachedGmailToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage issues
  }
}

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In requires a browser environment.'));
  }
  if (window.google?.accounts?.oauth2) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In.')));
      return;
    }
    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Could not load Google Identity Services. Check your internet connection.'));
    document.head.appendChild(script);
  });
}

/**
 * Requests a read-only Gmail OAuth token (`gmail.readonly`) using Google Identity Services.
 * Only called on explicit user action. Token stays strictly in sessionStorage.
 */
export async function requestGmailAccessToken(clientId: string): Promise<string> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Please enter your Google OAuth Client ID first.');
  }
  await loadGoogleIdentityScript();

  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('Google OAuth client failed to initialize.'));
      return;
    }
    const tokenClient = oauth2.initTokenClient({
      client_id: trimmed,
      scope: 'https://www.googleapis.com/auth/gmail.readonly',
      callback: (res) => {
        if (res.error || !res.access_token) {
          reject(new Error(res.error_description || res.error || 'Gmail sign-in cancelled.'));
          return;
        }
        const expiresInSec = res.expires_in ?? 3500;
        const stored: StoredToken = {
          accessToken: res.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
        };
        try {
          sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(stored));
        } catch {
          // Ignore storage error
        }
        resolve(res.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Google OAuth window was closed.'));
      },
    });
    tokenClient.requestAccessToken({ prompt: '' });
  });
}

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

export interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
  headers?: { name: string; value: string }[];
}

export interface GmailApiMessage {
  id: string;
  internalDate?: string;
  snippet?: string;
  payload?: GmailPayloadPart;
}

function extractTextFromPart(part?: GmailPayloadPart): string {
  if (!part) return '';
  if (part.mimeType === 'text/plain' && part.body?.data) {
    return decodeBase64Url(part.body.data);
  }
  if (part.parts?.length) {
    const plain = part.parts.map(extractTextFromPart).filter(Boolean).join('\n');
    if (plain) return plain;
  }
  if (part.mimeType === 'text/html' && part.body?.data) {
    return decodeBase64Url(part.body.data)
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  return '';
}

export function parseGmailMessagePayload(message: GmailApiMessage): {
  id: string;
  subject: string;
  from?: string;
  body: string;
  receivedDate: Date;
  externalUrl: string;
} {
  const headers = message.payload?.headers ?? [];
  const getHeader = (name: string) =>
    headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value;

  const subject = getHeader('Subject') || '(No subject)';
  const from = getHeader('From');
  const body = extractTextFromPart(message.payload) || message.snippet || '';
  const receivedMs = message.internalDate ? Number(message.internalDate) : Date.now();
  return {
    id: message.id,
    subject,
    from,
    body,
    receivedDate: Number.isFinite(receivedMs) ? new Date(receivedMs) : new Date(),
    externalUrl: `https://mail.google.com/mail/u/0/#all/${message.id}`,
  };
}

export async function fetchGmailProfile(accessToken: string): Promise<string | undefined> {
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return undefined;
  const json = (await res.json()) as { emailAddress?: string };
  return json.emailAddress;
}

export async function fetchGmailDeadlineItems(
  connection: ExternalConnection,
  accessToken: string,
): Promise<DetectedExternalItem[]> {
  const query = connection.config.gmailQuery?.trim() || DEFAULT_GMAIL_QUERY;
  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(query)}&maxResults=25`;

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!listRes.ok) {
    if (listRes.status === 401) {
      clearCachedGmailToken();
      throw new Error('Gmail session expired. Click "Sign in & Sync" to reconnect.');
    }
    throw new Error(`Gmail API returned HTTP ${listRes.status}.`);
  }

  const listJson = (await listRes.json()) as { messages?: { id: string }[] };
  const ids = (listJson.messages ?? []).map((m) => m.id);
  const allItems: DetectedExternalItem[] = [];

  for (const id of ids) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!msgRes.ok) continue;
    const msgJson = (await msgRes.json()) as GmailApiMessage;
    const parsed = parseGmailMessagePayload(msgJson);
    const extracted = extractDeadlinesFromEmail(parsed);
    allItems.push(...extracted);
  }

  return allItems;
}
