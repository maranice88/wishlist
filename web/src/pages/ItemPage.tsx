import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BackButton, ErrorNote, IconPhoto, Loading, Screen } from '../ui';
import { claim, unclaim, useEventData } from './Wishlist';

const PRIORITY = ['', 'Nice to have', 'Would love', 'Top wish'];

export default function ItemPage() {
  const { eventId, itemId } = useParams();
  const { data, setData, error, setError, reload } = useEventData(eventId);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  if (!data) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  const item = data.items.find((i) => i.id === itemId);
  if (!item) return <Screen className="pad"><p>This item was removed.</p><Link to={`/e/${eventId}`}>Back to the list</Link></Screen>;

  const taken = item.remaining === 0 && item.mine === 0;
  const maxQty = Math.max(1, item.remaining);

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
        <BackButton to={`/e/${eventId}`} label="Back to wishlist" />
        <span className="tag">{item.room} · {PRIORITY[item.priority]}</span>
      </div>
      <div className="pad stack grow" style={{ gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 26 }}>{item.name}</h1>
          {item.price && <p style={{ margin: '6px 0 0', fontSize: 20, fontWeight: 600, color: 'var(--green)' }}>≈ {item.price}</p>}
          {item.qty > 1 && <p className="small muted" style={{ margin: '6px 0 0' }}>{item.remaining} of {item.qty} still needed{item.mine ? ` · you're bringing ${item.mine}` : ''}</p>}
        </div>
        {item.note && <p className="card" style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}><b>Note:</b> {item.note}</p>}
        {item.links.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <span className="eyebrow">Where to find it</span>
            {item.links.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="card row between" style={{ textDecoration: 'none', color: 'var(--ink)', fontWeight: 500, fontSize: 14, border: '1px solid #E2DFD8' }}>
                {l.label}<span className="small muted">View product ↗</span>
              </a>
            ))}
          </div>
        )}
        {item.mine > 0 && (
          <div className="success">
            <b style={{ color: 'var(--green-dark)' }}>It's yours — thank you!</b><br />
            Others now see this as picked.
            {data.event.address ? <> Deliver to:<br /><span className="muted">{data.event.address}</span></> : null}
          </div>
        )}
        <ErrorNote error={error} />
      </div>
      <div className="bottom-bar" style={{ flexWrap: 'wrap' }}>
        {taken ? (
          <button className="btn block" disabled>Already picked by someone</button>
        ) : (
          <>
            {item.qty > 1 && item.remaining > 0 && (
              <div className="qty" aria-label="How many">
                <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Fewer">−</button>
                <span>{Math.min(qty, maxQty)}</span>
                <button onClick={() => setQty((q) => Math.min(maxQty, q + 1))} aria-label="More">+</button>
              </div>
            )}
            {item.remaining > 0 && <button className="btn grow" disabled={busy} onClick={() => act('claim')}>{item.mine ? 'Pick more' : "I'll buy this"}</button>}
            {item.mine > 0 && <button className="btn secondary" style={{ flexBasis: '100%' }} disabled={busy} onClick={() => act('unclaim')}>Undo my pick</button>}
          </>
        )}
      </div>
    </Screen>
  );
}
