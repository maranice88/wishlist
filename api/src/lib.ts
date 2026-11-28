import { createHmac, createHash, randomInt, randomBytes, timingSafeEqual } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';

// ---------- config ----------
export const cfg = {
  get table() { return need('TABLE_NAME'); },
  get photosBucket() { return need('PHOTOS_BUCKET'); },
  get jwtSecret() { return need('JWT_SECRET'); },
  get appUrl() { return (process.env.APP_URL || '').replace(/\/$/, ''); },
  get fromEmail() { return process.env.FROM_EMAIL || ''; },
  get sesRegion() { return process.env.SES_REGION || process.env.AWS_REGION || 'eu-central-1'; },
  get adminEmails() { return (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean); },
  get devLogCodes() { return process.env.DEV_LOG_CODES === '1'; },
};
function need(k: string): string {
  const v = process.env[k];
  if (!v) throw new Error(`Missing env ${k}`);
  return v;
}

// ---------- clients (lazy so tests can point them elsewhere) ----------
let _ddb: DynamoDBDocumentClient | undefined;
export function ddb(): DynamoDBDocumentClient {
  if (!_ddb) {
    const endpoint = process.env.DYNAMODB_ENDPOINT;
    const raw = new DynamoDBClient(endpoint ? { endpoint, region: 'local', credentials: { accessKeyId: 'x', secretAccessKey: 'x' } } : {});
    _ddb = DynamoDBDocumentClient.from(raw, { marshallOptions: { removeUndefinedValues: true } });
  }
  return _ddb;
}
let _s3: S3Client | undefined;
export function s3(): S3Client { return (_s3 ??= new S3Client({})); }
let _ses: SESv2Client | undefined;
function ses(): SESv2Client { return (_ses ??= new SESv2Client({ region: cfg.sesRegion })); }

// ---------- http ----------
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const bad = (m: string) => new HttpError(400, m);
export const notFound = (m = 'Not found') => new HttpError(404, m);
export const forbidden = (m = 'Forbidden') => new HttpError(403, m);
export const conflict = (m: string) => new HttpError(409, m);

export function str(v: unknown, field: string, max = 500, optional = false): string {
  if (v === undefined || v === null || v === '') {
    if (optional) return '';
    throw bad(`${field} is required`);
  }
  if (typeof v !== 'string') throw bad(`${field} must be text`);
  const t = v.trim();
  if (t.length > max) throw bad(`${field} is too long`);
  return t;
}
export function int(v: unknown, field: string, min: number, max: number, dflt?: number): number {
  if ((v === undefined || v === null || v === '') && dflt !== undefined) return dflt;
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw bad(`${field} must be a whole number between ${min} and ${max}`);
  return n;
}
export function httpUrl(v: unknown, field: string, optional = true): string {
  const s = str(v, field, 2000, optional);
  if (!s) return '';
  let u: URL;
  try { u = new URL(s); } catch { throw bad(`${field} is not a valid link`); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw bad(`${field} must start with http(s)://`);
  return u.toString();
}
export function normEmail(v: unknown): string {
  const e = str(v, 'email', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw bad('Please enter a valid email');
  return e;
}

// ---------- ids ----------
export function id(len = 10): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}
export function sixDigitCode(): string { return String(randomInt(0, 1_000_000)).padStart(6, '0'); }
export function hashCode(email: string, code: string): string {
  return createHash('sha256').update(`${cfg.jwtSecret}:${email}:${code}`).digest('hex');
}
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- jwt (HS256, no deps) ----------
export interface Claims { sub: string; name: string; exp: number }
const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url');
export function signToken(email: string, name: string, days = 90): string {
  const header = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64u(JSON.stringify({ sub: email, name, exp: Math.floor(Date.now() / 1000) + days * 86400 }));
  const sig = createHmac('sha256', cfg.jwtSecret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}
export function verifyToken(token: string): Claims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const sig = createHmac('sha256', cfg.jwtSecret).update(`${parts[0]}.${parts[1]}`).digest('base64url');
  if (!safeEqual(sig, parts[2])) return null;
  try {
    const c = JSON.parse(Buffer.from(parts[1], 'base64url').toString()) as Claims;
    if (typeof c.sub !== 'string' || typeof c.exp !== 'number' || c.exp < Date.now() / 1000) return null;
    return c;
  } catch { return null; }
}

// ---------- email ----------
export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  if (cfg.devLogCodes || !cfg.fromEmail) {
    console.log(JSON.stringify({ devEmail: { to, subject, text } }));
    return;
  }
  await ses().send(new SendEmailCommand({
    FromEmailAddress: cfg.fromEmail,
    Destination: { ToAddresses: [to] },
    Content: { Simple: { Subject: { Data: subject, Charset: 'UTF-8' }, Body: { Text: { Data: text, Charset: 'UTF-8' } } } },
  }));
}
/** Notifications must never break the user's action. */
export async function notify(to: string, subject: string, text: string): Promise<void> {
  try { await sendEmail(to, subject, text); } catch (e) { console.error('notify failed', e); }
}
