export interface User { email: string; name: string; isAdmin: boolean }
export interface EventInfo {
  id: string; title: string; type: string; date: string; welcome: string; splashPhotos: string[];
  inviteCode?: string; showClaimers?: boolean; address?: string; ownerEmail?: string;
  /** CHF cap per guest (picks + vouchers); 0 = no limit */
  maxPerGuest: number;
  /** true = owners cannot see who picked what */
  surprise: boolean;
}
export interface Link { label: string; url: string }
export interface Item {
  id: string; name: string; room: string; price: string; qty: number; claimedQty: number; remaining: number; mine: number;
  note: string; links: Link[]; image: string; priority: number; createdAt: string;
  claimers?: { email: string; name: string; qty: number }[];
}
export interface Store { id: string; name: string; url: string; hint: string }
export interface EventData {
  event: EventInfo; canManage: boolean; items: Item[]; stores: Store[];
  stats: { totalQty: number; claimedQty: number; mine: number; spent: number };
}

/** Same rule as the API: the number inside a free-text price, 0 if none. */
export function priceNum(s: string): number {
  const m = (s || '').replace(/['’\s]/g, '').replace(',', '.').match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : 0;
}
/** "107" -> "CHF 107"; anything already carrying a currency or words is left as typed. */
export const fmtPrice = (s: string) => (/^\s*\d+(?:[.,]\d+)?\s*$/.test(s || '') ? `CHF ${s.trim()}` : (s || ''));
/** True when one unit of this item costs more than the per-guest cap, so only vouchers can help. */
export const voucherOnly = (price: string, max: number) => max > 0 && priceNum(price) > max;

import { getLang, t } from './i18n';

const TOKEN = 'wl.token';
const USER = 'wl.user';

function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}
export function getUser(): User | null {
  try { const s = storage()?.getItem(USER); return s ? JSON.parse(s) : null; } catch { return null; }
}
export function setSession(token: string, user: User) {
  storage()?.setItem(TOKEN, token);
  storage()?.setItem(USER, JSON.stringify(user));
}
export function logout() {
  storage()?.removeItem(TOKEN);
  storage()?.removeItem(USER);
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const token = storage()?.getItem(TOKEN);
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'x-lang': getLang(), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    logout();
    if (!location.pathname.startsWith('/login') && !location.pathname.startsWith('/i/')) {
      location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
    }
  }
  if (!res.ok) throw new ApiError(res.status, data.error || t('requestFailed', { status: res.status }));
  return data as T;
}

/** Upload a photo straight to S3 with a presigned POST; returns the stored path (/photos/...). */
export async function uploadPhoto(eventId: string, file: File): Promise<string> {
  const { upload, url } = await api<{ upload: { url: string; fields: Record<string, string> }; url: string }>(
    'POST', `/events/${eventId}/uploads`, { contentType: file.type || 'image/jpeg' });
  const form = new FormData();
  Object.entries(upload.fields).forEach(([k, v]) => form.append(k, v));
  form.append('file', file);
  const res = await fetch(upload.url, { method: 'POST', body: form });
  if (!res.ok) throw new ApiError(res.status, t('uploadFailed'));
  return url;
}
