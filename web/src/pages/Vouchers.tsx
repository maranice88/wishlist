import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, getUser } from '../api';
import { BackButton, ErrorNote, Loading, Screen } from '../ui';
import { useEventData } from './Wishlist';

const TINTS = ['#F6E7A8', '#DDE3EC', '#EFE3DA', '#E3EFE8', '#F2DCDC', '#E8E2D6'];
const AMOUNTS = ['CHF 50', 'CHF 100', 'CHF 200'];

export default function Vouchers() {
  const { eventId } = useParams();
  const { data, error, setError } = useEventData(eventId);
  const [storeIdx, setStoreIdx] = useState(0);
  const [amount, setAmount] = useState('CHF 100');
  const [other, setOther] = useState('');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!data) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  const stores = data.stores;
  const store = stores[storeIdx];
  const finalAmount = amount === 'Other' ? (other.trim() ? `CHF ${other.trim()}` : '') : amount;

  async function send() {
    if (!store || !finalAmount) return;
    setBusy(true); setError('');
    try {
      await api('POST', `/events/${eventId}/vouchers`, { store: store.name, amount: finalAmount, message });
      setDone(true);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Screen>
      <div className="top row" style={{ flexDirection: 'row' }}>
        <BackButton to={`/e/${eventId}`} label="Back to wishlist" />
        <h1 style={{ fontSize: 24 }}>Gift vouchers</h1>
      </div>
      <div className="pad stack" style={{ paddingTop: 8, gap: 16 }}>
        <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Didn't find the right item? A voucher from one of these stores helps just as much. You buy it on the store's site.</p>
        {stores.length === 0 && <p className="muted">No stores added yet.</p>}
        <div className="grid2">
          {stores.map((s, i) => (
            <button key={s.id} className={`store ${i === storeIdx ? 'on' : ''}`} onClick={() => { setStoreIdx(i); setDone(false); }}>
              <span className="badge" style={{ background: TINTS[i % TINTS.length] }}>{s.name[0]}</span>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{s.name}</span>
              {s.hint && <span className="tiny">{s.hint}</span>}
            </button>
          ))}
        </div>

        {store && !done && (
          <div className="card stack">
            <a href={store.url} target="_blank" rel="noopener noreferrer" className="btn dark">Buy a {store.name} voucher ↗</a>
            <span className="lbl">Then let us know — how much?</span>
            <div className="chips wrap">
              {[...AMOUNTS, 'Other'].map((a) => <button key={a} className={`chip ${amount === a ? 'on' : ''}`} onClick={() => setAmount(a)}>{a}</button>)}
            </div>
            {amount === 'Other' && (
              <div className="field">
                <label className="lbl" htmlFor="amt">Amount in CHF</label>
                <input id="amt" className="input" inputMode="decimal" value={other} onChange={(e) => setOther(e.target.value.replace(/[^\d.]/g, ''))} />
              </div>
            )}
            <div className="field">
              <label className="lbl" htmlFor="msg">Message (optional)</label>
              <textarea id="msg" className="input" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Congrats on the new place!" maxLength={500} />
            </div>
            <ErrorNote error={error} />
            <button className="btn" disabled={busy || !finalAmount} onClick={send}>I sent a voucher</button>
          </div>
        )}
        {done && (
          <div className="success stack" style={{ gap: 6, alignItems: 'flex-start' }}>
            <b style={{ fontSize: 16, color: 'var(--green-dark)' }}>Thank you, {getUser()?.name}!</b>
            <span>We've noted your {finalAmount} {store?.name} voucher.</span>
            <button className="btn ghost" style={{ padding: 0, color: 'var(--green)' }} onClick={() => { setDone(false); setMessage(''); }}>Send another</button>
          </div>
        )}
      </div>
    </Screen>
  );
}
