import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { BackButton, ErrorNote, Loading, Screen } from '../ui';
import { useEventData } from './Wishlist';
import { useT } from '../i18n';

const BRANDS: Record<string, [string, string]> = { ikea: ['#0058A3', '#FFDA1A'], galaxus: ['#1C1B19', '#fff'], digitec: ['#0B5FFF', '#fff'], manor: ['#C8102E', '#fff'], coop: ['#E30613', '#fff'], migros: ['#FF6600', '#fff'] };
const FALLBACK = ['#E3EFE8', '#F1E8DC', '#E3E6EC', '#F2DCDC', '#F6E7A8', '#E8E2D6'];

export default function Vouchers() {
  const { eventId } = useParams();
  const nav = useNavigate();
  const { data, error, setError } = useEventData(eventId);
  const [storeIdx, setStoreIdx] = useState(0);
  const [amount, setAmount] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const t = useT();
  if (!data) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  const stores = data.stores;
  const store = stores[storeIdx];
  const max = data.event.maxPerGuest || 0;
  const left = Math.max(0, Math.round(max - data.stats.spent));
  const quick = [20, 50, 100].filter((n) => max === 0 || n < left);
  // default: what fits. With a limit, the biggest quick amount under what's left (or everything left); without, CHF 100.
  const value = amount ?? (max > 0 ? (quick[quick.length - 1] ?? left) : 100);
  const over = max > 0 && value > left;
  const picked = Math.round(data.stats.spent);

  async function send() {
    if (!store || value <= 0 || over) return;
    setBusy(true); setError('');
    const amt = `CHF ${value}`;
    try {
      await api('POST', `/events/${eventId}/vouchers`, { store: store.name, amount: amt, message });
      nav(`/e/${eventId}/thanks?amount=${encodeURIComponent(amt)}&store=${encodeURIComponent(store.name)}`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Screen>
      <div className="top row" style={{ flexDirection: 'row' }}>
        <BackButton to={`/e/${eventId}`} label={t('backToList')} />
        <h1 style={{ fontSize: 24 }}>{t('v.title')}</h1>
      </div>
      <div className="pad stack grow" style={{ paddingTop: 4, gap: 16 }}>
        <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{t('v.intro2')}</p>
        {stores.length === 0 && <p className="muted">{t('v.noStores')}</p>}
        <div className={stores.length >= 3 ? 'grid3' : 'grid2'}>
          {stores.map((s, i) => {
            const brand = BRANDS[s.name.toLowerCase()];
            const [bg, fg] = brand || [FALLBACK[i % FALLBACK.length], 'var(--green)'];
            const short = !!brand && s.name.length <= 4;
            return (
              <button key={s.id} className={`store ${i === storeIdx ? 'on' : ''}`} onClick={() => setStoreIdx(i)}>
                <span className="badge" style={{ background: bg, color: fg, fontSize: short ? 13 : 18 }} aria-hidden="true">{short ? s.name.toUpperCase() : s.name[0]}</span>
                <span>{s.name}</span>
              </button>
            );
          })}
        </div>

        {store && (
          <div className="card stack" style={{ gap: 16, padding: 18, borderRadius: 26, boxShadow: 'var(--shadow-2)' }}>
            <a href={store.url} target="_blank" rel="noopener noreferrer" className="btn dark" style={{ height: 48, fontSize: 15 }}>{t('v.open', { store: store.name })}</a>

            <div className="stack" style={{ gap: 10 }}>
              <label className="eyebrow" htmlFor="amount">{t('v.howMuch2')}</label>
              <div className="stepper">
                <button type="button" aria-label={t('v.less')} onClick={() => setAmount(Math.max(0, value - 10))}>−</button>
                <div className="amt">
                  <span>CHF</span>
                  <input id="amount" inputMode="numeric" value={value} onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)} />
                </div>
                <button type="button" aria-label={t('v.more')} onClick={() => setAmount(value + 10)}>+</button>
              </div>
              <div className="chips" style={{ justifyContent: 'center' }}>
                {quick.map((n) => <button key={n} type="button" className={`chip ${value === n ? 'on' : ''}`} onClick={() => setAmount(n)}>{n}</button>)}
                {max > 0 && left > 0 && <button type="button" className={`chip ${value === left ? 'on' : ''}`} onClick={() => setAmount(left)}>{t('v.allLeft', { n: left })}</button>}
              </div>
            </div>

            {max > 0 && (
              <div className="stack" style={{ gap: 6 }}>
                <div className="row between small muted" style={{ fontSize: 12 }}>
                  <span>{t('v.yourBudget', { max })}</span>
                  <b style={{ color: over ? 'var(--red)' : 'var(--ink)' }}>{t('v.split', { picked, voucher: value })}</b>
                </div>
                <div className="progress split">
                  <div style={{ width: `${Math.min(100, (picked / max) * 100)}%` }} />
                  <div className="gold" style={{ width: `${Math.min(100 - Math.min(100, (picked / max) * 100), (value / max) * 100)}%` }} />
                </div>
              </div>
            )}

            <div className="field">
              <label className="eyebrow" htmlFor="msg">{t('v.card')}</label>
              <textarea id="msg" className="input" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('v.messagePh')} maxLength={500} />
            </div>
            <ErrorNote error={error} />
          </div>
        )}
      </div>
      {store && (
        <div className="bottom-bar">
          <button className="btn block" disabled={busy || value <= 0 || over} onClick={send}>{t('v.gifted', { n: value })}</button>
        </div>
      )}
    </Screen>
  );
}
