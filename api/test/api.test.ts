// End-to-end tests of the API against an in-memory DynamoDB (dynalite).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DynamoDBClient, CreateTableCommand } from '@aws-sdk/client-dynamodb';

const require = createRequire(import.meta.url);
const dynalite = require('dynalite');
let server: any;
let handler: (ev: any) => Promise<any>;
const sentCodes: Record<string, string> = {};

before(async () => {
  server = dynalite({ createTableMs: 0 });
  await new Promise<void>((r) => server.listen(4599, r));
  Object.assign(process.env, {
    DYNAMODB_ENDPOINT: 'http://localhost:4599', TABLE_NAME: 'wishlist', PHOTOS_BUCKET: 'b', JWT_SECRET: 'test-secret',
    ADMIN_EMAILS: 'maran@example.com', DEV_LOG_CODES: '1', APP_URL: 'https://x.test',
  });
  const c = new DynamoDBClient({ endpoint: 'http://localhost:4599', region: 'local', credentials: { accessKeyId: 'x', secretAccessKey: 'x' } });
  await c.send(new CreateTableCommand({
    TableName: 'wishlist', BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [{ AttributeName: 'pk', AttributeType: 'S' }, { AttributeName: 'sk', AttributeType: 'S' }],
    KeySchema: [{ AttributeName: 'pk', KeyType: 'HASH' }, { AttributeName: 'sk', KeyType: 'RANGE' }],
  }));
  const orig = console.log;
  console.log = (...a: any[]) => {
    const m = typeof a[0] === 'string' && a[0].match(/"to":"([^"]+)".*(?:Your login code|Dein Anmeldecode): (\d{6})/);
    if (m) sentCodes[m[1]] = m[2]; else orig(...a);
  };
  ({ handler } = await import('../src/handler.ts'));
});
after(() => server.close());

let lang = 'en';
async function call(method: string, path: string, body?: unknown, token?: string, query?: Record<string, string>) {
  const r = await handler({
    rawPath: path, requestContext: { http: { method } }, headers: { 'x-lang': lang, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined, queryStringParameters: query,
  });
  return { status: r.statusCode as number, body: JSON.parse(r.body) };
}
async function login(email: string, name: string) {
  assert.equal((await call('POST', '/api/auth/start', { email, name })).status, 200);
  const r = await call('POST', '/api/auth/verify', { email, code: sentCodes[email] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}

let admin = '', priya = '', anil = '', stranger = '', eventId = '', invite = '', itemId = '', platesId = '';

test('login with email code', async () => {
  admin = await login('maran@example.com', 'Maran');
  const me = await call('GET', '/api/me', undefined, admin);
  assert.equal(me.body.user.isAdmin, true);
  // wrong code is rejected, and code can only be used once
  await call('POST', '/api/auth/start', { email: 'x@example.com', name: 'X' });
  assert.equal((await call('POST', '/api/auth/verify', { email: 'x@example.com', code: '000000' === sentCodes['x@example.com'] ? '111111' : '000000' })).status, 400);
  assert.equal((await call('POST', '/api/auth/verify', { email: 'x@example.com', code: sentCodes['x@example.com'] })).status, 200);
  assert.equal((await call('POST', '/api/auth/verify', { email: 'x@example.com', code: sentCodes['x@example.com'] })).status, 400);
  assert.equal((await call('GET', '/api/me', undefined, 'bad.token.here')).status, 401);
});

test('admin creates event; guests join via invite', async () => {
  priya = await login('priya@example.com', 'Priya');
  anil = await login('anil@example.com', 'Anil');
  stranger = await login('stranger@example.com', 'Stranger');
  assert.equal((await call('POST', '/api/events', { title: 'Our new home', type: 'housewarming' }, priya)).status, 403);
  const ev = await call('POST', '/api/events', { title: 'Our new home', type: 'housewarming', address: 'Street 1' }, admin);
  assert.equal(ev.status, 200);
  eventId = ev.body.event.id; invite = ev.body.event.inviteCode;
  assert.equal((await call('GET', `/api/invite/${invite}`)).body.event.title, 'Our new home');
  for (const t of [priya, anil]) assert.equal((await call('POST', '/api/join', { inviteCode: invite }, t)).status, 200);
  assert.equal((await call('GET', `/api/events/${eventId}`, undefined, stranger)).status, 403);
  const g = await call('GET', `/api/events/${eventId}`, undefined, priya);
  assert.equal(g.status, 200);
  assert.equal(g.body.event.address, undefined, 'guests do not get admin fields');
});

test('admin adds items and stores; guests cannot', async () => {
  // new lists default to CHF 200 per guest; the tests above/below assume no limit unless they set one
  assert.equal((await call('PATCH', `/api/events/${eventId}`, { maxPerGuest: 0 }, admin)).status, 200);
  const a = await call('POST', `/api/events/${eventId}/items`, { name: 'Espresso machine', room: 'Kitchen', price: 'CHF 349', links: [{ url: 'https://www.galaxus.ch/x' }] }, admin);
  assert.equal(a.status, 200, JSON.stringify(a.body)); itemId = a.body.item.id;
  assert.equal(a.body.item.links[0].label, 'galaxus.ch');
  const p = await call('POST', `/api/events/${eventId}/items`, { name: 'Dinner plates', room: 'Kitchen', qty: 12 }, admin);
  platesId = p.body.item.id;
  assert.equal((await call('POST', `/api/events/${eventId}/items`, { name: 'Hack' }, priya)).status, 403);
  assert.equal((await call('POST', `/api/events/${eventId}/stores`, { name: 'IKEA', url: 'https://www.ikea.com/ch' }, admin)).status, 200);
  assert.equal((await call('POST', `/api/events/${eventId}/stores`, { name: 'Bad', url: 'javascript:alert(1)' }, admin)).status, 400);
});

test('two guests claiming the same item at once: exactly one wins', async () => {
  const [r1, r2] = await Promise.all([
    call('POST', `/api/events/${eventId}/items/${itemId}/claim`, {}, priya),
    call('POST', `/api/events/${eventId}/items/${itemId}/claim`, {}, anil),
  ]);
  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [200, 409]);
  const winner = r1.status === 200 ? priya : anil;
  const loser = r1.status === 200 ? anil : priya;
  const lv = await call('GET', `/api/events/${eventId}`, undefined, loser);
  const it = lv.body.items.find((i: any) => i.id === itemId);
  assert.equal(it.remaining, 0); assert.equal(it.mine, 0); assert.equal(it.claimers, undefined);
  // loser cannot unclaim; winner can, then it is free again
  assert.equal((await call('DELETE', `/api/events/${eventId}/items/${itemId}/claim`, undefined, loser)).status, 400);
  assert.equal((await call('DELETE', `/api/events/${eventId}/items/${itemId}/claim`, undefined, winner)).status, 200);
  assert.equal((await call('POST', `/api/events/${eventId}/items/${itemId}/claim`, {}, loser)).status, 200);
});

test('quantity items can be shared and never over-claimed', async () => {
  assert.equal((await call('POST', `/api/events/${eventId}/items/${platesId}/claim`, { qty: 8 }, priya)).status, 200);
  assert.equal((await call('POST', `/api/events/${eventId}/items/${platesId}/claim`, { qty: 5 }, anil)).status, 409);
  assert.equal((await call('POST', `/api/events/${eventId}/items/${platesId}/claim`, { qty: 4 }, anil)).status, 200);
  const v = await call('GET', `/api/events/${eventId}`, undefined, anil);
  const it = v.body.items.find((i: any) => i.id === platesId);
  assert.equal(it.remaining, 0); assert.equal(it.mine, 4);
  // admin cannot lower qty below what is claimed
  assert.equal((await call('PUT', `/api/events/${eventId}/items/${platesId}`, { qty: 6 }, admin)).status, 400);
  assert.equal((await call('DELETE', `/api/events/${eventId}/items/${platesId}/claim`, undefined, anil, { qty: '2' })).status, 200);
  const v2 = await call('GET', `/api/events/${eventId}`, undefined, anil);
  assert.equal(v2.body.items.find((i: any) => i.id === platesId).mine, 2);
});

test('surprise mode hides who picked what from the owner until switched off', async () => {
  let a = await call('GET', `/api/events/${eventId}`, undefined, admin);
  assert.equal(a.body.items[0].claimers, undefined);
  await call('POST', `/api/events/${eventId}/vouchers`, { store: 'IKEA', amount: 'CHF 100', message: 'Congrats!' }, priya);
  let d = await call('GET', `/api/events/${eventId}/admin`, undefined, admin);
  assert.equal(d.body.vouchers[0].name, undefined);
  assert.equal(d.body.guests.length, 2);
  await call('PATCH', `/api/events/${eventId}`, { showClaimers: true }, admin);
  a = await call('GET', `/api/events/${eventId}`, undefined, admin);
  assert.ok(a.body.items.some((i: any) => i.claimers?.length));
  d = await call('GET', `/api/events/${eventId}/admin`, undefined, admin);
  assert.equal(d.body.vouchers[0].name, 'Priya');
});

test('splash photos must belong to the event', async () => {
  assert.equal((await call('PATCH', `/api/events/${eventId}`, { splashPhotos: ['/photos/otherevent/x.jpg'] }, admin)).status, 400);
  const ok = await call('PATCH', `/api/events/${eventId}`, { splashPhotos: [`/photos/${eventId}/a.jpg`] }, admin);
  assert.deepEqual(ok.body.event.splashPhotos, [`/photos/${eventId}/a.jpg`]);
});

test('German: code email, error messages and owner notification follow the language', async () => {
  const logs: string[] = [];
  const orig = console.log;
  console.log = (...a: any[]) => { if (typeof a[0] === 'string') logs.push(a[0]); orig(...a); }; // orig also captures the code
  try {
    lang = 'de';
    assert.equal((await call('POST', '/api/auth/start', { email: 'heidi@example.com', name: 'Heidi' })).status, 200);
    assert.ok(logs.some((l) => l.includes('Dein Anmeldecode')), 'login code email is German');
    const wrong = await call('POST', '/api/auth/verify', { email: 'heidi@example.com', code: '000000' === sentCodes['heidi@example.com'] ? '111111' : '000000' });
    assert.equal(wrong.body.error, 'Dieser Code stimmt nicht');
    const heidi = (await call('POST', '/api/auth/verify', { email: 'heidi@example.com', code: sentCodes['heidi@example.com'] })).body.token;
    assert.equal((await call('GET', '/api/events/nope', undefined, heidi)).body.error, 'Liste nicht gefunden');
    assert.equal((await call('GET', '/api/me')).body.error, 'Bitte melde dich an');
    // the admin logged in in English earlier, so the pick notification to the owner stays English even when the guest uses German
    await call('POST', '/api/join', { inviteCode: invite }, heidi);
    logs.length = 0;
    const r = await call('POST', `/api/events/${eventId}/items`, { name: 'Kettle', qty: 1 }, admin);
    await call('POST', `/api/events/${eventId}/items/${r.body.item.id}/claim`, { qty: 1 }, heidi);
    assert.ok(logs.some((l) => l.includes('was picked')), 'owner notification uses the owner language');
  } finally { console.log = orig; lang = 'en'; }
});

test('per-guest limit: caps picks + vouchers, pricier items are voucher-only', async () => {
  const { priceNum } = await import('../src/handler.ts');
  assert.equal(priceNum("CHF 1'299.90"), 1299.9); assert.equal(priceNum('49,90'), 49.9); assert.equal(priceNum(''), 0);
  const ev = (await call('POST', '/api/events', { title: 'Budget test' }, admin)).body.event;
  assert.equal(ev.maxPerGuest, 200);
  const inv = (await call('GET', `/api/events/${ev.id}`, undefined, admin)).body.event.inviteCode;
  const lena = await login('lena@example.com', 'Lena');
  await call('POST', '/api/join', { inviteCode: inv }, lena);
  const mk = async (name: string, price: string, qty = 1) => (await call('POST', `/api/events/${ev.id}/items`, { name, room: 'Kitchen', price, qty }, admin)).body.item.id;
  const vacuum = await mk('Vacuum', 'CHF 349'); const pan = await mk('Pan', 'CHF 120'); const mugs = await mk('Mugs', 'CHF 30', 6); const free = await mk('Mystery', '');
  await call('POST', `/api/events/${ev.id}/stores`, { name: 'IKEA', url: 'https://www.ikea.com/ch' }, admin);
  // above the cap: nobody can pick it
  const r = await call('POST', `/api/events/${ev.id}/items/${vacuum}/claim`, {}, lena);
  assert.equal(r.status, 400); assert.match(r.body.error, /above the CHF 200 limit/);
  // 120 ok, then 3 × 30 = 90 would make 210 → refused, 2 × 30 fine
  assert.equal((await call('POST', `/api/events/${ev.id}/items/${pan}/claim`, {}, lena)).status, 200);
  assert.equal((await call('POST', `/api/events/${ev.id}/items/${mugs}/claim`, { qty: 3 }, lena)).status, 400);
  assert.equal((await call('POST', `/api/events/${ev.id}/items/${mugs}/claim`, { qty: 2 }, lena)).status, 200);
  assert.equal((await call('GET', `/api/events/${ev.id}`, undefined, lena)).body.stats.spent, 180);
  // items without a price never count
  assert.equal((await call('POST', `/api/events/${ev.id}/items/${free}/claim`, {}, lena)).status, 200);
  // vouchers share the same budget: 20 left
  assert.equal((await call('POST', `/api/events/${ev.id}/vouchers`, { store: 'IKEA', amount: 'CHF 50' }, lena)).status, 400);
  assert.equal((await call('POST', `/api/events/${ev.id}/vouchers`, { store: 'IKEA', amount: 'CHF 20' }, lena)).status, 200);
  // German message; owner can switch the limit off
  lang = 'de';
  assert.match((await call('POST', `/api/events/${ev.id}/items/${vacuum}/claim`, {}, lena)).body.error, /Limit von CHF 200/);
  lang = 'en';
  assert.equal((await call('PATCH', `/api/events/${ev.id}`, { maxPerGuest: 0 }, admin)).status, 200);
  assert.equal((await call('POST', `/api/events/${ev.id}/items/${vacuum}/claim`, {}, lena)).status, 200);
});

test('personal guest links: enter without email, pick, revoke and rotate', async () => {
  const c = await call('POST', `/api/events/${eventId}/guests`, { name: 'Auntie Mala', message: 'We saved you the comfy chair!' }, admin);
  assert.equal(c.status, 200, JSON.stringify(c.body));
  const token = c.body.guest.url.split('/g/')[1];
  assert.equal((await call('POST', `/api/events/${eventId}/guests`, { name: 'X' }, priya)).status, 403);
  const land = await call('GET', `/api/g/${token}`);
  assert.equal(land.status, 200); assert.equal(land.body.guest.name, 'Auntie Mala'); assert.equal(land.body.event.id, eventId);
  const enter = await call('POST', `/api/g/${token}/enter`);
  assert.equal(enter.status, 200); assert.equal(enter.body.eventId, eventId); assert.equal(enter.body.user.isAdmin, false);
  const mala = enter.body.token as string;
  const list = await call('GET', `/api/events/${eventId}`, undefined, mala);
  assert.equal(list.status, 200); assert.equal(list.body.canManage, false);
  const it = (await call('POST', `/api/events/${eventId}/items`, { name: 'Comfy chair', room: 'Living', price: 'CHF 90' }, admin)).body.item;
  assert.equal((await call('POST', `/api/events/${eventId}/items/${it.id}/claim`, {}, mala)).status, 200);
  const adm = await call('GET', `/api/events/${eventId}/admin`, undefined, admin);
  assert.ok(adm.body.links.some((l: any) => l.name === 'Auntie Mala' && l.openedAt));
  assert.ok(adm.body.guests.some((g: any) => g.name === 'Auntie Mala'));
  // rotate: old link dead, new one works; revoke: dead
  const rot = await call('POST', `/api/events/${eventId}/guests/${c.body.guest.id}/rotate`, {}, admin);
  assert.equal((await call('GET', `/api/g/${token}`)).status, 404);
  const token2 = rot.body.guest.url.split('/g/')[1];
  assert.equal((await call('GET', `/api/g/${token2}`)).status, 200);
  assert.equal((await call('DELETE', `/api/events/${eventId}/guests/${c.body.guest.id}`, undefined, admin)).status, 200);
  assert.equal((await call('GET', `/api/g/${token2}`)).status, 404);
  assert.equal((await call('GET', '/api/g/nope')).status, 404);
});
