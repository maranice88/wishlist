import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { GetCommand, PutCommand, QueryCommand, UpdateCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import {
  cfg, ddb, s3, HttpError, bad, notFound, forbidden, conflict, str, int, httpUrl, normEmail,
  id, sixDigitCode, hashCode, safeEqual, signToken, verifyToken, sendEmail, notify,
} from './lib.js';
import { fetchPreview, fetchImage } from './preview.js';
import { langOf, mail, translateError, type Lang } from './i18n.js';

// ======================= types =======================
type Role = 'owner' | 'guest';
interface Me { email: string; name: string }
interface EventMeta {
  id: string; title: string; type: string; date: string; address: string; welcome: string;
  ownerEmail: string; inviteCode: string; splashPhotos: string[]; showClaimers: boolean; createdAt: string;
  /** CHF cap per guest across picks + vouchers; 0 = no limit. Items priced above it are voucher-only. */
  maxPerGuest?: number;
}
interface Item {
  id: string; name: string; room: string; price: string; qty: number; claimedQty: number;
  claims: Record<string, number>; claimNames: Record<string, string>;
  note: string; links: { label: string; url: string }[]; image: string; priority: number; createdAt: string;
}
interface Store { id: string; name: string; url: string; hint: string }
interface Voucher { id: string; store: string; amount: string; message: string; email: string; name: string; createdAt: string }

const EVENT_TYPES = ['housewarming', 'birthday', 'wedding', 'baby', 'other'];
const MAX_SPLASH = 4;
const DEFAULT_MAX_PER_GUEST = 200;

/** Reads the number out of a free-text price like "CHF 349.90", "1'299.–" or "49,90". 0 if none. */
export function priceNum(s: string): number {
  const m = (s || '').replace(/['’\s]/g, '').replace(',', '.').match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : 0;
}
/** What a guest has committed so far in this list: picked items × price + reported vouchers. */
async function spentBy(eventId: string, email: string, items?: Item[]): Promise<number> {
  const [its, vouchers] = await Promise.all([items ?? queryPrefix<Item>(`EVENT#${eventId}`, 'ITEM#'), queryPrefix<Voucher>(`EVENT#${eventId}`, 'VOUCHER#')]);
  return its.reduce((s, i) => s + (i.claims?.[email] || 0) * priceNum(i.price), 0)
    + vouchers.filter((v) => v.email === email).reduce((s, v) => s + priceNum(v.amount), 0);
}
const overLimit = (max: number) => bad(`That would take you over the CHF ${max} limit per guest for this list`);

// ======================= entry =======================
type Ctx = { method: string; path: string; params: Record<string, string>; body: any; me: Me | null; ev: APIGatewayProxyEventV2; lang: Lang };
type Handler = (c: Ctx) => Promise<unknown>;
const routes: { method: string; re: RegExp; keys: string[]; auth: boolean; fn: Handler }[] = [];
function route(method: string, pattern: string, auth: boolean, fn: Handler) {
  const keys: string[] = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([A-Za-z0-9_-]+)'; }) + '$');
  routes.push({ method, re, keys, auth, fn });
}

export async function handler(ev: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const method = ev.requestContext?.http?.method || 'GET';
  const path = (ev.rawPath || '/').replace(/\/+$/, '') || '/';
  const lang = langOf(ev.headers as Record<string, string | undefined>);
  try {
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = path.match(r.re);
      if (!m) continue;
      const params: Record<string, string> = {};
      r.keys.forEach((k, i) => (params[k] = m[i + 1]));
      let body: any = {};
      if (ev.body) {
        const raw = ev.isBase64Encoded ? Buffer.from(ev.body, 'base64').toString() : ev.body;
        try { body = JSON.parse(raw); } catch { throw bad('Invalid JSON'); }
        if (typeof body !== 'object' || body === null || Array.isArray(body)) throw bad('Invalid body');
      }
      const me = authUser(ev);
      if (r.auth && !me) throw new HttpError(401, 'Please log in');
      const out = await r.fn({ method, path, params, body, me, ev, lang });
      return json(200, out ?? { ok: true });
    }
    return json(404, { error: translateError('Not found', lang) });
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: translateError(e.message, lang) });
    if ((e as { name?: string })?.name === 'ConditionalCheckFailedException') return json(409, { error: translateError('Someone just changed this — please refresh', lang) });
    console.error(e);
    return json(500, { error: translateError('Something went wrong', lang) });
  }
}
function json(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return { statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) };
}
function authUser(ev: APIGatewayProxyEventV2): Me | null {
  const h = ev.headers?.authorization || ev.headers?.Authorization || '';
  const m = /^Bearer (.+)$/.exec(h);
  if (!m) return null;
  const c = verifyToken(m[1]);
  return c ? { email: c.sub, name: c.name } : null;
}

// ======================= db helpers =======================
const T = () => cfg.table;
async function get<X>(pk: string, sk: string): Promise<X | undefined> {
  const r = await ddb().send(new GetCommand({ TableName: T(), Key: { pk, sk } }));
  return r.Item as X | undefined;
}
async function put(item: Record<string, unknown>, cond?: string) {
  await ddb().send(new PutCommand({ TableName: T(), Item: item, ConditionExpression: cond }));
}
async function queryPrefix<X>(pk: string, prefix: string): Promise<X[]> {
  const out: X[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const r = await ddb().send(new QueryCommand({
      TableName: T(), KeyConditionExpression: 'pk = :pk AND begins_with(sk, :p)',
      ExpressionAttributeValues: { ':pk': pk, ':p': prefix }, ExclusiveStartKey,
    }));
    out.push(...((r.Items || []) as X[]));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}
const strip = <X extends object>(x: X): X => { const { pk, sk, ...rest } = x as X & { pk?: string; sk?: string }; return rest as X; };

const isAdmin = (me: Me) => cfg.adminEmails.includes(me.email);
async function loadEvent(eventId: string): Promise<EventMeta> {
  const e = await get<EventMeta>(`EVENT#${eventId}`, 'META');
  if (!e) throw notFound('Event not found');
  return e;
}
function canManage(me: Me, e: EventMeta) { return e.ownerEmail === me.email || isAdmin(me); }
async function access(me: Me, eventId: string): Promise<{ event: EventMeta; manage: boolean }> {
  const event = await loadEvent(eventId);
  if (canManage(me, event)) return { event, manage: true };
  const member = await get(`USER#${me.email}`, `EVENT#${eventId}`);
  if (!member) throw forbidden('You have not been invited to this list');
  return { event, manage: false };
}
async function requireManage(me: Me, eventId: string): Promise<EventMeta> {
  const { event, manage } = await access(me, eventId);
  if (!manage) throw forbidden();
  return event;
}

function photoUrl(key: string): string {
  if (!key) return '';
  return key.startsWith('http') ? key : `/${key}`;
}
function publicEvent(e: EventMeta, manage: boolean) {
  return {
    id: e.id, title: e.title, type: e.type, date: e.date, welcome: e.welcome, maxPerGuest: e.maxPerGuest || 0, surprise: !e.showClaimers,
    splashPhotos: (e.splashPhotos || []).map(photoUrl),
    ...(manage ? { inviteCode: e.inviteCode, showClaimers: e.showClaimers, address: e.address, ownerEmail: e.ownerEmail } : {}),
  };
}
function itemView(i: Item, me: Me, manage: boolean, showClaimers: boolean) {
  const mine = i.claims?.[me.email] || 0;
  const base = {
    id: i.id, name: i.name, room: i.room, price: i.price, qty: i.qty, claimedQty: i.claimedQty,
    remaining: Math.max(0, i.qty - i.claimedQty), mine, note: i.note, links: i.links || [],
    image: photoUrl(i.image), priority: i.priority, createdAt: i.createdAt,
  };
  if (manage && showClaimers) {
    return { ...base, claimers: Object.entries(i.claims || {}).filter(([, n]) => n > 0).map(([email, n]) => ({ email, name: i.claimNames?.[email] || email, qty: n })) };
  }
  return base;
}
const sortItems = (a: Item, b: Item) => (b.priority - a.priority) || a.room.localeCompare(b.room) || a.createdAt.localeCompare(b.createdAt);

// ======================= auth =======================
route('POST', '/api/auth/start', false, async ({ body, lang }) => {
  const email = normEmail(body.email);
  const name = str(body.name, 'name', 60, true);
  const existing = await get<{ sentAt: number }>(`AUTH#${email}`, 'CODE');
  if (existing && Date.now() - existing.sentAt < 30_000) throw new HttpError(429, 'Please wait a few seconds before asking for a new code');
  const code = sixDigitCode();
  await put({ pk: `AUTH#${email}`, sk: 'CODE', codeHash: hashCode(email, code), attempts: 0, sentAt: Date.now(), name, lang, ttl: Math.floor(Date.now() / 1000) + 600 });
  const m = mail.code(lang, name, code);
  try {
    await sendEmail(email, m.subject, m.text);
  } catch (e) {
    // SES sandbox: only verified recipients can receive mail. Tell the guest what to do instead of a generic 500.
    if ((e as { name?: string })?.name === 'MessageRejected') {
      console.error('sendEmail rejected', (e as Error).message);
      throw new HttpError(503, 'We cannot send email to this address yet. Ask the list owner to add you');
    }
    throw e;
  }
  return { ok: true };
});

route('POST', '/api/auth/verify', false, async ({ body, lang }) => {
  const email = normEmail(body.email);
  const code = str(body.code, 'code', 10).replace(/\s/g, '');
  const rec = await get<{ codeHash: string; attempts: number; ttl: number; name: string }>(`AUTH#${email}`, 'CODE');
  if (!rec || rec.ttl < Date.now() / 1000) throw bad('This code has expired — please ask for a new one');
  if (rec.attempts >= 5) throw bad('Too many tries — please ask for a new code');
  if (!safeEqual(rec.codeHash, hashCode(email, code))) {
    await ddb().send(new UpdateCommand({ TableName: T(), Key: { pk: `AUTH#${email}`, sk: 'CODE' }, UpdateExpression: 'ADD attempts :one', ExpressionAttributeValues: { ':one': 1 } }));
    throw bad('That code is not right');
  }
  await ddb().send(new DeleteCommand({ TableName: T(), Key: { pk: `AUTH#${email}`, sk: 'CODE' } }));
  const profile = await get<{ name: string }>(`USER#${email}`, 'PROFILE');
  const name = rec.name || profile?.name || email.split('@')[0];
  await put({ pk: `USER#${email}`, sk: 'PROFILE', email, name, lang, updatedAt: new Date().toISOString() });
  const me = { email, name };
  return { token: signToken(email, name), user: { ...me, isAdmin: isAdmin(me) } };
});

route('GET', '/api/me', true, async ({ me }) => ({ user: { ...me!, isAdmin: isAdmin(me!) } }));

async function ownerLang(email: string): Promise<Lang> {
  const p = await get<{ lang?: string }>(`USER#${email}`, 'PROFILE');
  return p?.lang === 'de' ? 'de' : 'en';
}

// ======================= events =======================
route('GET', '/api/invite/:code', false, async ({ params }) => {
  const inv = await get<{ eventId: string }>(`INVITE#${params.code}`, 'META');
  if (!inv) throw notFound('This invite link is not valid');
  const e = await loadEvent(inv.eventId);
  return { event: { id: e.id, title: e.title, type: e.type, welcome: e.welcome, splashPhotos: (e.splashPhotos || []).map(photoUrl) } };
});

route('POST', '/api/join', true, async ({ me, body }) => {
  const code = str(body.inviteCode, 'inviteCode', 40);
  const inv = await get<{ eventId: string }>(`INVITE#${code}`, 'META');
  if (!inv) throw notFound('This invite link is not valid');
  const e = await loadEvent(inv.eventId);
  const role: Role = canManage(me!, e) ? 'owner' : 'guest';
  await put({ pk: `USER#${me!.email}`, sk: `EVENT#${e.id}`, eventId: e.id, title: e.title, role, joinedAt: new Date().toISOString() });
  await put({ pk: `EVENT#${e.id}`, sk: `MEMBER#${me!.email}`, email: me!.email, name: me!.name, role, joinedAt: new Date().toISOString() });
  return { eventId: e.id };
});


// ======================= personal guest links =======================
// A guest link logs a named person in without email: GUESTLINK#token -> {eventId, guestId}; EVENT#id / GLINK#guestId holds the record.
interface GuestLink { guestId: string; token: string; name: string; message: string; createdAt: string; openedAt?: string; revoked?: boolean }
const guestEmail = (guestId: string) => `guest:${guestId}`;
function guestLinkView(g: GuestLink) {
  return { id: g.guestId, name: g.name, message: g.message, url: g.revoked ? '' : `${cfg.appUrl}/g/${g.token}`, createdAt: g.createdAt, openedAt: g.openedAt || '', revoked: !!g.revoked };
}

route('POST', '/api/events/:eventId/guests', true, async ({ me, params, body }) => {
  const e = await requireManage(me!, params.eventId);
  const g: GuestLink = { guestId: id(10), token: id(24), name: str(body.name, 'name', 60), message: str(body.message, 'message', 300, true), createdAt: new Date().toISOString() };
  await put({ pk: `EVENT#${e.id}`, sk: `GLINK#${g.guestId}`, ...g });
  await put({ pk: `GUESTLINK#${g.token}`, sk: 'META', eventId: e.id, guestId: g.guestId });
  return { guest: guestLinkView(g) };
});

/** Rotate (new token) or revoke a personal link. The old token stops working either way. */
route('POST', '/api/events/:eventId/guests/:guestId/rotate', true, async ({ me, params }) => {
  const e = await requireManage(me!, params.eventId);
  const g = await get<GuestLink>(`EVENT#${e.id}`, `GLINK#${params.guestId}`);
  if (!g) throw notFound('Guest not found');
  await ddb().send(new DeleteCommand({ TableName: T(), Key: { pk: `GUESTLINK#${g.token}`, sk: 'META' } }));
  const next: GuestLink = { ...g, token: id(24), revoked: false };
  await put({ pk: `EVENT#${e.id}`, sk: `GLINK#${g.guestId}`, ...next });
  await put({ pk: `GUESTLINK#${next.token}`, sk: 'META', eventId: e.id, guestId: g.guestId });
  return { guest: guestLinkView(next) };
});
route('DELETE', '/api/events/:eventId/guests/:guestId', true, async ({ me, params }) => {
  const e = await requireManage(me!, params.eventId);
  const g = await get<GuestLink>(`EVENT#${e.id}`, `GLINK#${params.guestId}`);
  if (!g) throw notFound('Guest not found');
  await ddb().send(new DeleteCommand({ TableName: T(), Key: { pk: `GUESTLINK#${g.token}`, sk: 'META' } }));
  await put({ pk: `EVENT#${e.id}`, sk: `GLINK#${g.guestId}`, ...g, revoked: true });
  return { guest: guestLinkView({ ...g, revoked: true }) };
});

async function guestByToken(token: string): Promise<{ e: EventMeta; g: GuestLink }> {
  const ref = await get<{ eventId: string; guestId: string }>(`GUESTLINK#${str(token, 'token', 40)}`, 'META');
  const g = ref && await get<GuestLink>(`EVENT#${ref.eventId}`, `GLINK#${ref.guestId}`);
  if (!ref || !g || g.revoked) throw notFound('This link is no longer valid');
  return { e: await loadEvent(ref.eventId), g };
}
/** What the landing animation needs, before anyone is logged in. */
route('GET', '/api/g/:token', false, async ({ params }) => {
  const { e, g } = await guestByToken(params.token);
  return { event: { id: e.id, title: e.title, type: e.type, welcome: e.welcome, splashPhotos: (e.splashPhotos || []).map(photoUrl) }, guest: { name: g.name, message: g.message } };
});
/** Logs the link's person in: a session for the synthetic user guest:<id>, joined to the event. */
route('POST', '/api/g/:token/enter', false, async ({ params, lang }) => {
  const { e, g } = await guestByToken(params.token);
  const email = guestEmail(g.guestId);
  const now = new Date().toISOString();
  await Promise.all([
    put({ pk: `USER#${email}`, sk: 'PROFILE', name: g.name, lang, viaLink: true }),
    put({ pk: `USER#${email}`, sk: `EVENT#${e.id}`, eventId: e.id, title: e.title, role: 'guest', joinedAt: g.openedAt || now }),
    put({ pk: `EVENT#${e.id}`, sk: `MEMBER#${email}`, email, name: g.name, role: 'guest', joinedAt: g.openedAt || now }),
    put({ pk: `EVENT#${e.id}`, sk: `GLINK#${g.guestId}`, ...g, openedAt: g.openedAt || now }),
  ]);
  return { token: signToken(email, g.name), user: { email, name: g.name, isAdmin: false }, eventId: e.id };
});

route('GET', '/api/events', true, async ({ me }) => {
  const mine = await queryPrefix<{ eventId: string; title: string; role: Role }>(`USER#${me!.email}`, 'EVENT#');
  return { events: mine.map((m) => ({ id: m.eventId, title: m.title, role: m.role })) };
});

route('POST', '/api/events', true, async ({ me, body }) => {
  if (!isAdmin(me!)) throw forbidden('Only admins can create lists');
  const e: EventMeta = {
    id: id(), title: str(body.title, 'title', 80), type: EVENT_TYPES.includes(body.type) ? body.type : 'other',
    date: str(body.date, 'date', 20, true), address: str(body.address, 'address', 300, true), welcome: str(body.welcome, 'welcome', 300, true),
    ownerEmail: me!.email, inviteCode: id(12), splashPhotos: [], showClaimers: false, createdAt: new Date().toISOString(),
    maxPerGuest: DEFAULT_MAX_PER_GUEST,
  };
  await put({ pk: `EVENT#${e.id}`, sk: 'META', ...e }, 'attribute_not_exists(pk)');
  await put({ pk: `INVITE#${e.inviteCode}`, sk: 'META', eventId: e.id });
  await put({ pk: `USER#${me!.email}`, sk: `EVENT#${e.id}`, eventId: e.id, title: e.title, role: 'owner', joinedAt: e.createdAt });
  return { event: publicEvent(e, true) };
});

route('GET', '/api/events/:eventId', true, async ({ me, params }) => {
  const { event, manage } = await access(me!, params.eventId);
  const [items, stores] = await Promise.all([
    queryPrefix<Item>(`EVENT#${event.id}`, 'ITEM#'),
    queryPrefix<Store>(`EVENT#${event.id}`, 'STORE#'),
  ]);
  const totalQty = items.reduce((s, i) => s + i.qty, 0);
  const claimedQty = items.reduce((s, i) => s + Math.min(i.qty, i.claimedQty), 0);
  const spent = event.maxPerGuest ? await spentBy(event.id, me!.email, items) : 0;
  return {
    event: publicEvent(event, manage), canManage: manage,
    items: items.sort(sortItems).map((i) => itemView(i, me!, manage, event.showClaimers)),
    stores: stores.map(strip).sort((a, b) => a.name.localeCompare(b.name)),
    stats: { totalQty, claimedQty, mine: items.filter((i) => (i.claims?.[me!.email] || 0) > 0).length, spent },
  };
});

route('PATCH', '/api/events/:eventId', true, async ({ me, params, body }) => {
  const e = await requireManage(me!, params.eventId);
  const next: EventMeta = { ...e };
  if ('title' in body) next.title = str(body.title, 'title', 80);
  if ('type' in body) next.type = EVENT_TYPES.includes(body.type) ? body.type : 'other';
  if ('date' in body) next.date = str(body.date, 'date', 20, true);
  if ('address' in body) next.address = str(body.address, 'address', 300, true);
  if ('welcome' in body) next.welcome = str(body.welcome, 'welcome', 300, true);
  if ('showClaimers' in body) next.showClaimers = body.showClaimers === true;
  if ('maxPerGuest' in body) next.maxPerGuest = int(body.maxPerGuest, 'maxPerGuest', 0, 100000, 0);
  if ('splashPhotos' in body) {
    if (!Array.isArray(body.splashPhotos) || body.splashPhotos.length > MAX_SPLASH) throw bad(`Up to ${MAX_SPLASH} splash photos`);
    next.splashPhotos = body.splashPhotos.map((k: unknown) => ownPhotoKey(k, e.id));
  }
  await put({ pk: `EVENT#${e.id}`, sk: 'META', ...next });
  if (next.title !== e.title) await put({ pk: `USER#${e.ownerEmail}`, sk: `EVENT#${e.id}`, eventId: e.id, title: next.title, role: 'owner', joinedAt: e.createdAt });
  return { event: publicEvent(next, true) };
});

/** Only accept photo keys that belong to this event (uploaded via /uploads). Accepts "/photos/.." or "photos/..". */
function ownPhotoKey(v: unknown, eventId: string): string {
  const s = str(v, 'photo', 300).replace(/^\//, '');
  if (!s.startsWith(`photos/${eventId}/`) || s.includes('..')) throw bad('Invalid photo');
  return s;
}

// ======================= items =======================
async function resolveImage(v: unknown, eventId: string): Promise<string> {
  if (v === undefined || v === null || v === '') return '';
  const s = str(v, 'image', 2000);
  if (s.startsWith('/photos/') || s.startsWith('photos/')) return ownPhotoKey(s, eventId);
  // External image (e.g. from a product page): copy it into our bucket so it keeps working.
  const url = httpUrl(s, 'image', false);
  const img = await fetchImage(url);
  const key = `photos/${eventId}/${id(14)}.${img.ext}`;
  await s3().send(new PutObjectCommand({ Bucket: cfg.photosBucket, Key: key, Body: img.body, ContentType: img.contentType, CacheControl: 'public, max-age=31536000, immutable' }));
  return key;
}
function parseLinks(v: unknown): { label: string; url: string }[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 6) throw bad('Up to 6 links');
  return v.map((l: any, i: number) => {
    const url = httpUrl(l?.url, `link ${i + 1}`, false);
    const label = str(l?.label, 'link label', 40, true) || new URL(url).hostname.replace(/^www\./, '');
    return { label, url };
  });
}

route('POST', '/api/events/:eventId/items', true, async ({ me, params, body }) => {
  const e = await requireManage(me!, params.eventId);
  const item: Item = {
    id: id(), name: str(body.name, 'name', 100), room: str(body.room, 'room', 40, true) || 'Other',
    price: str(body.price, 'price', 40, true), qty: int(body.qty, 'quantity', 1, 100, 1), claimedQty: 0, claims: {}, claimNames: {},
    note: str(body.note, 'note', 500, true), links: parseLinks(body.links), image: await resolveImage(body.image, e.id),
    priority: int(body.priority, 'priority', 1, 3, 2), createdAt: new Date().toISOString(),
  };
  await put({ pk: `EVENT#${e.id}`, sk: `ITEM#${item.id}`, ...item });
  return { item: itemView(item, me!, true, e.showClaimers) };
});

route('PUT', '/api/events/:eventId/items/:itemId', true, async ({ me, params, body }) => {
  const e = await requireManage(me!, params.eventId);
  const cur = await get<Item>(`EVENT#${e.id}`, `ITEM#${params.itemId}`);
  if (!cur) throw notFound('Item not found');
  const qty = int(body.qty, 'quantity', 1, 100, cur.qty);
  if (qty < cur.claimedQty) throw bad(`${cur.claimedQty} are already picked — quantity can't go below that`);
  const image = body.image === undefined ? cur.image : (body.image === photoUrl(cur.image) ? cur.image : await resolveImage(body.image, e.id));
  const vals = {
    ':name': str(body.name ?? cur.name, 'name', 100), ':room': str(body.room ?? cur.room, 'room', 40, true) || 'Other',
    ':price': str(body.price ?? cur.price, 'price', 40, true), ':qty': qty, ':note': str(body.note ?? cur.note, 'note', 500, true),
    ':links': body.links === undefined ? cur.links : parseLinks(body.links), ':image': image,
    ':priority': int(body.priority, 'priority', 1, 3, cur.priority), ':claimed': cur.claimedQty,
  };
  // claimedQty may only have stayed the same since we read it, otherwise someone picked meanwhile.
  const r = await ddb().send(new UpdateCommand({
    TableName: T(), Key: { pk: `EVENT#${e.id}`, sk: `ITEM#${cur.id}` },
    UpdateExpression: 'SET #n = :name, room = :room, price = :price, qty = :qty, note = :note, links = :links, image = :image, priority = :priority',
    ConditionExpression: 'attribute_exists(pk) AND claimedQty = :claimed',
    ExpressionAttributeNames: { '#n': 'name' }, ExpressionAttributeValues: vals, ReturnValues: 'ALL_NEW',
  }));
  return { item: itemView(r.Attributes as Item, me!, true, e.showClaimers) };
});

route('DELETE', '/api/events/:eventId/items/:itemId', true, async ({ me, params }) => {
  const e = await requireManage(me!, params.eventId);
  await ddb().send(new DeleteCommand({ TableName: T(), Key: { pk: `EVENT#${e.id}`, sk: `ITEM#${params.itemId}` } }));
  return { ok: true };
});

// ----- claim / unclaim: one conditional update on the item, so two guests can never over-claim -----
route('POST', '/api/events/:eventId/items/:itemId/claim', true, async ({ me, params, body }) => {
  const { event } = await access(me!, params.eventId);
  const n = int(body.qty, 'quantity', 1, 100, 1);
  const cur = await get<Item>(`EVENT#${event.id}`, `ITEM#${params.itemId}`);
  if (!cur) throw notFound('Item not found');
  if (cur.claimedQty + n > cur.qty) throw conflict(cur.claimedQty >= cur.qty ? 'Sorry — someone just picked this' : `Only ${cur.qty - cur.claimedQty} left`);
  const max = event.maxPerGuest || 0;
  if (max > 0) {
    const unit = priceNum(cur.price);
    if (unit > max) throw bad(`This item is above the CHF ${max} limit per guest — chip in with a voucher instead`);
    if (unit > 0 && (await spentBy(event.id, me!.email)) + unit * n > max) throw overLimit(max);
  }
  let updated: Item;
  try {
    const r = await ddb().send(new UpdateCommand({
      TableName: T(), Key: { pk: `EVENT#${event.id}`, sk: `ITEM#${cur.id}` },
      UpdateExpression: 'SET claimedQty = claimedQty + :n, claims.#u = if_not_exists(claims.#u, :zero) + :n, claimNames.#u = :name',
      ConditionExpression: 'attribute_exists(pk) AND qty = :qty AND claimedQty <= :limit',
      ExpressionAttributeNames: { '#u': me!.email },
      ExpressionAttributeValues: { ':n': n, ':zero': 0, ':name': me!.name, ':qty': cur.qty, ':limit': cur.qty - n },
      ReturnValues: 'ALL_NEW',
    }));
    updated = r.Attributes as Item;
  } catch (e) {
    if ((e as { name?: string }).name === 'ConditionalCheckFailedException') throw conflict('Sorry — someone just picked this');
    throw e;
  }
  const m = mail.picked(await ownerLang(event.ownerEmail), event.showClaimers ? me!.name : null, cur.name, n, event.title, `${cfg.appUrl}/admin/e/${event.id}`);
  await notify(event.ownerEmail, m.subject, m.text);
  return { item: itemView(updated, me!, false, false) };
});

route('DELETE', '/api/events/:eventId/items/:itemId/claim', true, async ({ me, params, ev }) => {
  const { event } = await access(me!, params.eventId);
  const cur = await get<Item>(`EVENT#${event.id}`, `ITEM#${params.itemId}`);
  if (!cur) throw notFound('Item not found');
  const mine = cur.claims?.[me!.email] || 0;
  if (mine <= 0) throw bad("You haven't picked this item");
  const q = ev.queryStringParameters?.qty;
  const n = q ? int(q, 'quantity', 1, mine) : mine;
  try {
    const r = await ddb().send(new UpdateCommand({
      TableName: T(), Key: { pk: `EVENT#${event.id}`, sk: `ITEM#${cur.id}` },
      UpdateExpression: 'SET claimedQty = claimedQty - :n, claims.#u = claims.#u - :n',
      ConditionExpression: 'claims.#u >= :n',
      ExpressionAttributeNames: { '#u': me!.email }, ExpressionAttributeValues: { ':n': n }, ReturnValues: 'ALL_NEW',
    }));
    return { item: itemView(r.Attributes as Item, me!, false, false) };
  } catch (e) {
    if ((e as { name?: string }).name === 'ConditionalCheckFailedException') throw conflict('Please refresh and try again');
    throw e;
  }
});

// ======================= stores & vouchers =======================
route('POST', '/api/events/:eventId/stores', true, async ({ me, params, body }) => {
  const e = await requireManage(me!, params.eventId);
  const s: Store = { id: id(), name: str(body.name, 'name', 40), url: httpUrl(body.url, 'url', false), hint: str(body.hint, 'hint', 60, true) };
  await put({ pk: `EVENT#${e.id}`, sk: `STORE#${s.id}`, ...s });
  return { store: s };
});
route('DELETE', '/api/events/:eventId/stores/:storeId', true, async ({ me, params }) => {
  const e = await requireManage(me!, params.eventId);
  await ddb().send(new DeleteCommand({ TableName: T(), Key: { pk: `EVENT#${e.id}`, sk: `STORE#${params.storeId}` } }));
  return { ok: true };
});

route('POST', '/api/events/:eventId/vouchers', true, async ({ me, params, body }) => {
  const { event } = await access(me!, params.eventId);
  const v: Voucher = {
    id: `${Date.now()}-${id(4)}`, store: str(body.store, 'store', 40), amount: str(body.amount, 'amount', 20),
    message: str(body.message, 'message', 500, true), email: me!.email, name: me!.name, createdAt: new Date().toISOString(),
  };
  const max = event.maxPerGuest || 0;
  if (max > 0 && (await spentBy(event.id, me!.email)) + priceNum(v.amount) > max) throw overLimit(max);
  await put({ pk: `EVENT#${event.id}`, sk: `VOUCHER#${v.id}`, ...v });
  const m = mail.voucher(await ownerLang(event.ownerEmail), event.showClaimers ? me!.name : null, v.amount, v.store, event.title, event.showClaimers ? v.message : '');
  await notify(event.ownerEmail, m.subject, m.text);
  return { ok: true };
});

/** Owner dashboard: who joined, vouchers. Names only when surprise mode is off. */
route('GET', '/api/events/:eventId/admin', true, async ({ me, params }) => {
  const e = await requireManage(me!, params.eventId);
  const [members, vouchers, links] = await Promise.all([
    queryPrefix<{ email: string; name: string; role: Role; joinedAt: string }>(`EVENT#${e.id}`, 'MEMBER#'),
    queryPrefix<Voucher>(`EVENT#${e.id}`, 'VOUCHER#'),
    queryPrefix<GuestLink>(`EVENT#${e.id}`, 'GLINK#'),
  ]);
  return {
    links: links.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(guestLinkView),
    guests: members.filter((m) => m.role === 'guest').map((m) => ({ name: m.name, email: m.email, joinedAt: m.joinedAt })),
    vouchers: vouchers.reverse().map((v) => e.showClaimers
      ? { id: v.id, store: v.store, amount: v.amount, message: v.message, name: v.name, createdAt: v.createdAt }
      : { id: v.id, store: v.store, amount: v.amount, createdAt: v.createdAt }),
  };
});

// ======================= uploads & link preview =======================
route('POST', '/api/events/:eventId/uploads', true, async ({ me, params, body }) => {
  const e = await requireManage(me!, params.eventId);
  const types: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic' };
  const contentType = str(body.contentType, 'contentType', 40);
  const ext = types[contentType];
  if (!ext) throw bad('Please upload a JPG, PNG, WebP, GIF or HEIC photo');
  const key = `photos/${e.id}/${id(14)}.${ext}`;
  const post = await createPresignedPost(s3(), {
    Bucket: cfg.photosBucket, Key: key, Expires: 300,
    Conditions: [['content-length-range', 1, 15 * 1024 * 1024], ['eq', '$Content-Type', contentType]],
    Fields: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
  return { upload: post, key, url: `/${key}` };
});

route('POST', '/api/events/:eventId/preview', true, async ({ me, params, body }) => {
  await requireManage(me!, params.eventId);
  return { preview: await fetchPreview(httpUrl(body.url, 'url', false)) };
});

route('GET', '/api/health', false, async () => ({ ok: true }));
