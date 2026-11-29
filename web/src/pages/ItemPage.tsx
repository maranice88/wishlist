import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { voucherOnly } from '../api';
import { BackButton, ErrorNote, IconPhoto, Loading, Screen } from '../ui';
import { claim, unclaim, useEventData } from './Wishlist';
import { useT } from '../i18n';

export default function ItemPage() {
  const { eventId, itemId } = useParams();
  const { data, setData, error, setError, reload } = useEventData(eventId);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const t = useT();
  if (!data) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  const item = data.items.find((i) => i.id === itemId);
  if (!item) return <Screen className="pad"><p>{t('item.removed')}</p><Link to={`/e/${eventId}`}>{t('item.backToList')}</Link></Screen>;

  const taken = item.remaining === 0 && item.mine === 0;
  const maxQty = Math.max(1, item.remaining);
  const max = data.event.maxPerGuest || 0;
  const pricey = !taken && item.mine === 0 && voucherOnly(item.price, max);

  async function act(kind: 'claim' | 'unclaim') {
    setBusy(true); setError('');
    try {
      const updated = kind === 'claim' ? await claim(eventId!, item!, Math.min(qty, maxQty)) : await unclaim(eventId!, item!);
      setData((d) => d && { ...d, items: d.items.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)) });
      setQty(1);
    } catch (e) { setError((e as Error).message); reload(); } finally { setBusy(false); }
  }

  return (
    <Screen>
      <div className="hero" style={{ background: item.image ? '#fff' : undefined }}>
        {item.image ? <img src={item.image} alt={item.name} style={{ objectFit: 'contain' }} /> : <IconPhoto size={64} style={{ opacity: 0.35 }} />}
        <BackButton to={`/e/${eventId}`} label={t('backToList')} />
        <span className="tag">{item.room} · {t(`prio.${item.priority}`)}</span>
      </div>
      <div className="pad stack grow" style={{ gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 26 }}>{item.name}</h1>
          {item.price && <p style={{ margin: '6px 0 0', fontSize: 20, fontWeight: 600, color: 'var(--green)' }}>≈ {item.price}</p>}
          {item.qty > 1 && <p className="small muted" style={{ margin: '6px 0 0' }}>{t('item.stillNeeded', { remaining: item.remaining, qty: item.qty })}{item.mine ? t('item.youBring', { n: item.mine }) : ''}</p>}
        </div>
        {item.note && <p className="card" style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}><b>{t('item.note')}</b> {item.note}</p>}
        {item.links.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <span className="eyebrow">{t('item.where')}</span>
            {item.links.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="card row between" style={{ textDecoration: 'none', color: 'var(--ink)', fontWeight: 500, fontSize: 14, border: '1px solid #E2DFD8' }}>
                {l.label}<span className="small muted">{t('item.view')}</span>
              </a>
            ))}
          </div>
        )}
        {item.mine > 0 && (
          <div className="success">
            <b style={{ color: 'var(--green-dark)' }}>{t('item.yours')}</b><br />
            {t('item.othersSee')}
            {data.event.address ? <> {t('item.deliverTo')}<br /><span className="muted">{data.event.address}</span></> : null}
          </div>
        )}
        {pricey && <p className="card" style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>{t('item.overLimit', { max })}</p>}
        <ErrorNote error={error} />
      </div>
      <div className="bottom-bar" style={{ flexWrap: 'wrap' }}>
        {taken ? (
          <button className="btn block" disabled>{t('item.takenBtn')}</button>
        ) : pricey ? (
          <Link to={`/e/${eventId}/vouchers`} className="btn block">{t('item.chipIn')}</Link>
        ) : (
          <>
            {item.qty > 1 && item.remaining > 0 && (
              <div className="qty" aria-label={t('item.howMany')}>
                <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label={t('item.fewer')}>−</button>
                <span>{Math.min(qty, maxQty)}</span>
                <button onClick={() => setQty((q) => Math.min(maxQty, q + 1))} aria-label={t('item.more')}>+</button>
              </div>
            )}
            {item.remaining > 0 && <button className="btn grow" disabled={busy} onClick={() => act('claim')}>{item.mine ? t('item.pickMore') : t('item.buy')}</button>}
            {item.mine > 0 && <button className="btn secondary" style={{ flexBasis: '100%' }} disabled={busy} onClick={() => act('unclaim')}>{t('item.undo')}</button>}
          </>
        )}
      </div>
    </Screen>
  );
}
