import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { priceNum, voucherOnly } from '../api';
import { BackButton, ErrorNote, IconPhoto, Loading, Screen } from '../ui';
import { LimitSheet, claim, tintFor, unclaim, useEventData } from './Wishlist';
import { useT } from '../i18n';

export default function ItemPage() {
  const { eventId, itemId } = useParams();
  const nav = useNavigate();
  const { data, setData, error, setError, reload } = useEventData(eventId);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [limitSheet, setLimitSheet] = useState(false);
  const t = useT();
  if (!data) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  const item = data.items.find((i) => i.id === itemId);
  if (!item) return <Screen className="pad"><p>{t('item.removed')}</p><Link to={`/e/${eventId}`}>{t('item.backToList')}</Link></Screen>;

  const taken = item.remaining === 0 && item.mine === 0;
  const maxQty = Math.max(1, item.remaining);
  const max = data.event.maxPerGuest || 0;
  const pricey = !taken && item.mine === 0 && voucherOnly(item.price, max);
  const n = Math.min(qty, maxQty);
  const unit = priceNum(item.price);
  const leftAfter = max > 0 ? Math.round(max - data.stats.spent - unit * n) : 0;
  const ownerPhoto = data.event.splashPhotos[0];

  const left = Math.max(0, Math.round(max - data.stats.spent));
  async function act(kind: 'claim' | 'unclaim') {
    if (kind === 'claim' && max > 0 && unit > 0 && unit * n > left) { setLimitSheet(true); return; }
    setBusy(true); setError('');
    try {
      const updated = kind === 'claim' ? await claim(eventId!, item!, n) : await unclaim(eventId!, item!);
      setData((d) => d && { ...d, items: d.items.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)) });
      setQty(1);
      if (kind === 'claim') nav(`/e/${eventId}/thanks?item=${item!.id}`);
    } catch (e) {
      if (/limit/i.test((e as Error).message)) setLimitSheet(true); else setError((e as Error).message);
      reload();
    } finally { setBusy(false); }
  }

  return (
    <Screen>
      <LimitSheet open={limitSheet} onClose={() => setLimitSheet(false)} max={max} left={left} eventId={eventId!} hasStores={data.stores.length > 0} />
      <div className="hero" style={{ background: item.image ? '#fff' : tintFor(item.id) }}>
        {item.image ? <img src={item.image} alt={item.name} style={{ objectFit: 'contain' }} /> : <IconPhoto size={120} style={{ opacity: 0.3, color: 'var(--green)' }} />}
        <BackButton to={`/e/${eventId}`} label={t('backToList')} />
      </div>
      <div className="sheet">
        <div className="stack" style={{ gap: 6 }}>
          <div className="row" style={{ gap: 6 }}>
            {item.priority === 3 && <span className="pill dark">{t('prio.3')}</span>}
            <span className="eyebrow" style={{ fontWeight: 500 }}>{item.room}{item.priority !== 3 ? ` · ${t(`prio.${item.priority}`)}` : ''}</span>
          </div>
          <h1 style={{ fontSize: 26, lineHeight: 1.15 }}>{item.name}</h1>
          <div className="row" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
            {item.price && <span className="num" style={{ fontSize: 22, color: 'var(--green)' }}>{item.price}</span>}
            {max > 0 && item.price && !pricey && <span className="small muted">{t('item.within', { max })}</span>}
          </div>
          {item.qty > 1 && <p className="small muted" style={{ margin: 0 }}>{t('item.stillNeeded', { remaining: item.remaining, qty: item.qty })}{item.mine ? t('item.youBring', { n: item.mine }) : ''}</p>}
        </div>

        {item.note && (
          <div className="card row" style={{ alignItems: 'flex-start', gap: 12 }}>
            {ownerPhoto ? <img src={ownerPhoto} alt="" style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} /> : null}
            <div className="stack" style={{ gap: 3, minWidth: 0 }}>
              <span className="small" style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12 }}>{t('item.why')}</span>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{item.note}</p>
            </div>
          </div>
        )}

        {item.links.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <span className="eyebrow">{t('item.where')}</span>
            <div className={item.links.length > 1 ? 'grid2' : 'stack'}>
              {item.links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="card row between" style={{ textDecoration: 'none', color: 'var(--ink)', fontWeight: 600, fontSize: 14, padding: '12px 14px' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.label}</span><span className="small muted" style={{ flexShrink: 0 }}>↗</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {pricey && <p className="card" style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>{t('item.overLimit', { max })}</p>}
        {item.mine > 0 && (
          <div className="success">
            <b style={{ color: 'var(--green-dark)' }}>{t('item.yours')}</b><br />
            {t('item.othersSee')}
            {data.event.address ? <> {t('item.deliverTo')}<br /><span className="muted">{data.event.address}</span></> : null}
          </div>
        )}
        <ErrorNote error={error} />
      </div>

      <div className="bottom-bar" style={{ flexDirection: 'column', gap: 10 }}>
        {!taken && !pricey && max > 0 && unit > 0 && item.mine === 0 && (
          <>
            <div className="row between small muted" style={{ fontSize: 12 }}>
              <span>{t('item.budgetAfter')}</span>
              <b style={{ color: leftAfter < 0 ? 'var(--red)' : 'var(--ink)' }}>{t('item.leftOf', { left: leftAfter, max })}</b>
            </div>
            <div className="progress slim"><div style={{ width: `${Math.min(100, Math.max(0, ((max - leftAfter) / max) * 100))}%` }} /></div>
          </>
        )}
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          {taken ? (
            <button className="btn block" disabled>{t('item.takenBtn')}</button>
          ) : pricey ? (
            <Link to={`/e/${eventId}/vouchers`} className="btn block">{t('item.chipIn')}</Link>
          ) : (
            <>
              {item.qty > 1 && item.remaining > 0 && (
                <div className="qty" aria-label={t('item.howMany')}>
                  <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label={t('item.fewer')}>−</button>
                  <span>{n}</span>
                  <button onClick={() => setQty((q) => Math.min(maxQty, q + 1))} aria-label={t('item.more')}>+</button>
                </div>
              )}
              {item.remaining > 0 && <button className="btn grow" disabled={busy} onClick={() => act('claim')}>{item.mine ? t('item.pickMore') : t('item.buy')}</button>}
              {item.mine > 0 && <button className="btn secondary" style={{ flexBasis: '100%' }} disabled={busy} onClick={() => act('unclaim')}>{t('item.undo')}</button>}
            </>
          )}
        </div>
      </div>
    </Screen>
  );
}
