import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getUser } from '../api';
import { IconPhoto, Loading, Screen } from '../ui';
import { tintFor, unclaim, useEventData } from './Wishlist';
import { useT } from '../i18n';

/** The moment after a pick (?item=id) or a reported voucher (?amount=&store=). */
export default function Thanks() {
  const { eventId } = useParams();
  const [q] = useSearchParams();
  const nav = useNavigate();
  const { data, setData } = useEventData(eventId);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const t = useT();
  if (!data) return <Loading />;

  const item = data.items.find((i) => i.id === q.get('item'));
  const voucher = q.get('amount') ? { amount: q.get('amount')!, store: q.get('store') || '' } : null;
  const first = getUser()?.name?.trim().split(/\s+/)[0] || '';
  const [p1, p2] = data.event.splashPhotos;
  const max = data.event.maxPerGuest || 0;
  const link = item?.links[0];

  async function copy() {
    try { await navigator.clipboard.writeText(data!.event.address || ''); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ }
  }
  async function undo() {
    if (!item) return;
    setBusy(true);
    try {
      const updated = await unclaim(eventId!, item);
      setData((d) => d && { ...d, items: d.items.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)) });
      nav(`/e/${eventId}`, { replace: true });
    } finally { setBusy(false); }
  }

  return (
    <Screen className="thanks">
      <div className="blob b1" aria-hidden="true" /><div className="blob b2" aria-hidden="true" />
      <div className="stack rise" style={{ alignItems: 'center', gap: 14 }}>
        <div className="faces">
          {p1 ? <img src={p1} alt="" /> : <span className="ph" />}
          {p2 && <img src={p2} alt="" />}
        </div>
        <h1>{t('th.title', { name: first })}</h1>
        <p className="lead">{voucher ? t('th.voucher', voucher) : <>{t('th.body')}{data.event.showClaimers ? '' : t('th.surprise')}</>}</p>
      </div>

      {item && (
        <div className="receipt rise d1" style={{ marginTop: 28 }}>
          <div className="row" style={{ gap: 14 }}>
            <div style={{ width: 64, height: 64, borderRadius: 14, background: tintFor(item.id), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>
              {item.image ? <img src={item.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <IconPhoto size={30} style={{ color: 'var(--green)', opacity: 0.6 }} />}
            </div>
            <div className="stack" style={{ gap: 3, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.25 }}>{item.name}</span>
              <span className="small muted">{item.room}{item.price ? ` · ${item.price}` : ''}</span>
            </div>
          </div>
          {data.event.address && (
            <>
              <hr />
              <div className="stack" style={{ gap: 10 }}>
                <span className="eyebrow">{t('th.deliver')}</span>
                <div className="row between" style={{ gap: 10 }}>
                  <span style={{ fontSize: 14, lineHeight: 1.45, whiteSpace: 'pre-line' }}>{data.event.address}</span>
                  <button className="btn secondary sm" style={{ height: 36, padding: '0 12px', fontSize: 13, borderColor: 'var(--line)', color: 'var(--ink)' }} onClick={copy}>{copied ? t('th.copied') : t('th.copy')}</button>
                </div>
              </div>
            </>
          )}
          {link && <a href={link.url} target="_blank" rel="noopener noreferrer" className="btn dark" style={{ height: 46, fontSize: 14 }}>{t('th.buyAt', { store: link.label })}</a>}
        </div>
      )}

      {max > 0 && (
        <div className="budget rise d2" style={{ marginTop: 16 }}>
          <div className="row between"><span>{t('th.yourGifts')}</span><b style={{ color: '#fff' }}>CHF {Math.round(data.stats.spent)} / {max}</b></div>
          <div className="progress slim"><div style={{ width: `${Math.min(100, (data.stats.spent / max) * 100)}%` }} /></div>
        </div>
      )}

      <div className="stack rise d3" style={{ marginTop: 'auto', paddingTop: 24, gap: 6 }}>
        <Link to={`/e/${eventId}`} className="btn light block">{t('th.back')}</Link>
        {item && <button className="btn ghost" style={{ color: 'rgba(255,255,255,.85)' }} disabled={busy} onClick={undo}>{t('th.undo')}</button>}
        {voucher && <Link to={`/e/${eventId}/vouchers`} className="btn ghost" style={{ color: 'rgba(255,255,255,.85)' }}>{t('th.another')}</Link>}
      </div>
    </Screen>
  );
}
