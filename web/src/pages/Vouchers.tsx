import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, getUser } from '../api';
import { BackButton, ErrorNote, Loading, Screen } from '../ui';
import { useEventData } from './Wishlist';
import { useT } from '../i18n';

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
  const t = useT();
  if (!data) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  const stores = data.stores;
  const store = stores[storeIdx];
  const max = data.event.maxPerGuest || 0;
  const left = Math.max(0, max - data.stats.spent);
  const allowed = (a: string) => a === 'Other' || max === 0 || Number(a.replace(/\D/g, '')) <= left;
  // the preselected chip may be more than this guest has left: fall back to the first one that fits
  const sel = allowed(amount) ? amount : [...AMOUNTS, 'Other'].find(allowed)!;
  const finalAmount = sel === 'Other' ? (other.trim() ? `CHF ${other.trim()}` : '') : sel;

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
        <BackButton to={`/e/${eventId}`} label={t('backToList')} />
        <h1 style={{ fontSize: 24 }}>{t('v.title')}</h1>
      </div>
      <div className="pad stack" style={{ paddingTop: 8, gap: 16 }}>
        <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{t('v.intro')}</p>
        {stores.length === 0 && <p className="muted">{t('v.noStores')}</p>}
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
            <a href={store.url} target="_blank" rel="noopener noreferrer" className="btn dark">{t('v.buy', { store: store.name })}</a>
            <span className="lbl">{t('v.howMuch')}</span>
            {max > 0 && <span className="small muted">{t('v.limit', { left: Math.round(left), max })}</span>}
            <div className="chips wrap">
              {[...AMOUNTS, 'Other'].map((a) => <button key={a} className={`chip ${sel === a ? 'on' : ''}`} disabled={!allowed(a)} onClick={() => setAmount(a)}>{a === 'Other' ? t('v.other') : a}</button>)}
            </div>
            {sel === 'Other' && (
              <div className="field">
                <label className="lbl" htmlFor="amt">{t('v.amount')}</label>
                <input id="amt" className="input" inputMode="decimal" value={other} onChange={(e) => setOther(e.target.value.replace(/[^\d.]/g, ''))} />
              </div>
            )}
            <div className="field">
              <label className="lbl" htmlFor="msg">{t('v.message')}</label>
              <textarea id="msg" className="input" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('v.messagePh')} maxLength={500} />
            </div>
            <ErrorNote error={error} />
            <button className="btn" disabled={busy || !finalAmount} onClick={send}>{t('v.sent')}</button>
          </div>
        )}
        {done && (
          <div className="success stack" style={{ gap: 6, alignItems: 'flex-start' }}>
            <b style={{ fontSize: 16, color: 'var(--green-dark)' }}>{t('v.thanks', { name: getUser()?.name || '' })}</b>
            <span>{t('v.noted', { amount: finalAmount, store: store?.name || '' })}</span>
            <button className="btn ghost" style={{ padding: 0, color: 'var(--green)' }} onClick={() => { setDone(false); setMessage(''); }}>{t('v.another')}</button>
          </div>
        )}
      </div>
    </Screen>
  );
}
