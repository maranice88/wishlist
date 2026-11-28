import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { HttpError } from './lib.js';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

/** Refuse links that point at private / local addresses. */
async function assertPublic(url: string): Promise<void> {
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addrs.length) throw new HttpError(400, 'Could not reach that link');
  for (const a of addrs) {
    if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a) || a === '::1' || /^f[cd]/i.test(a) || /^fe80/i.test(a)) {
      throw new HttpError(400, 'That link is not allowed');
    }
  }
}

async function limitedFetch(url: string, accept: string, maxBytes: number): Promise<{ res: Response; body: Buffer }> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(current);
    const res = await fetch(current, { redirect: 'manual', headers: { 'user-agent': UA, accept, 'accept-language': 'de-CH,de;q=0.9,en;q=0.8' }, signal: AbortSignal.timeout(8000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location')!, current).toString();
      continue;
    }
    if (!res.ok || !res.body) throw new HttpError(400, `That site answered ${res.status}`);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > maxBytes) break;
      chunks.push(Buffer.from(chunk));
    }
    return { res, body: Buffer.concat(chunks) };
  }
  throw new HttpError(400, 'Too many redirects');
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).trim();

function meta(html: string, names: string[]): string {
  for (const n of names) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${n}["'][^>]*content=["']([^"']*)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${n}["']`, 'i');
    const m = html.match(re1) || html.match(re2);
    if (m?.[1]) return decode(m[1]);
  }
  return '';
}

function jsonLdProduct(html: string): { name?: string; image?: string; price?: string; currency?: string } {
  const blocks = html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const b of blocks) {
    try {
      const data = JSON.parse(b.replace(/^<script[^>]*>|<\/script>$/gi, ''));
      const list = ([] as any[]).concat(data['@graph'] || data);
      const p = list.find((x) => x && (x['@type'] === 'Product' || (Array.isArray(x['@type']) && x['@type'].includes('Product'))));
      if (p) {
        const offer = ([] as any[]).concat(p.offers || [])[0] || {};
        const img = ([] as any[]).concat(p.image || [])[0];
        return { name: p.name, image: typeof img === 'string' ? img : img?.url, price: offer.price ?? offer.lowPrice, currency: offer.priceCurrency };
      }
    } catch { /* ignore broken JSON-LD */ }
  }
  return {};
}

export async function fetchPreview(url: string): Promise<{ title: string; image: string; price: string; site: string }> {
  const { body } = await limitedFetch(url, 'text/html,application/xhtml+xml', 3 * 1024 * 1024);
  const html = body.toString('utf8');
  const ld = jsonLdProduct(html);
  const title = ld.name || meta(html, ['og:title', 'twitter:title']) || decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '');
  let image = ld.image || meta(html, ['og:image', 'og:image:secure_url', 'twitter:image']);
  if (image) image = new URL(image, url).toString();
  const amount = ld.price ?? meta(html, ['product:price:amount', 'og:price:amount', 'price']);
  const currency = ld.currency || meta(html, ['product:price:currency', 'og:price:currency', 'priceCurrency']) || 'CHF';
  const price = amount ? `${currency} ${amount}` : '';
  return { title: title.slice(0, 100), image, price, site: new URL(url).hostname.replace(/^www\./, '') };
}

export async function fetchImage(url: string): Promise<{ body: Buffer; contentType: string; ext: string }> {
  const { res, body } = await limitedFetch(url, 'image/*', 10 * 1024 * 1024 + 1);
  const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const exts: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };
  if (!exts[ct]) throw new HttpError(400, 'That link is not a photo we can use — please upload one instead');
  if (body.length > 10 * 1024 * 1024) throw new HttpError(400, 'That photo is too large');
  return { body, contentType: ct, ext: exts[ct] };
}
