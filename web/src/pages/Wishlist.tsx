import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getUser, voucherOnly, type EventData, type Item } from '../api';
import { ErrorNote, IconCheck, IconGift, IconHome, IconSettings, LangSwitch, Loading, Screen, Thumb } from '../ui';
import { useT } from '../i18n';

export function useEventData(eventId?: string) {
  const [data, setData] = useState<EventData | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    if (!eventId) return;
    api<EventData>('GET', `/events/${eventId}`).then(setData).catch((e) => setError(e.message));
  }, [eventId]);
  useEffect(() => {
    load();
    // keep "Already picked" fresh while the page is open
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 20000);
    return () => clearInterval(t);
  }, [load]);
  return { data, setData, error, setError, reload: load };
}

export async function claim(eventId: string, item: Item, qty: number): Promise<Item> {
  return (await api<{ item: Item }>('POST', `/events/${eventId}/items/${item.id}/claim`, { qty })).item;
}
export async function unclaim(eventId: string, item: Item): Promise<Item> {
  return (await api<{ item: Item }>('DELETE', `/events/${eventId}/items/${item.id}/claim`)).item;
}

export default function Wishlist() {
  const { eventId } = useParams();
  const { data, setData, error, setError, reload } = useEventData(eventId);
  const [room, setRoom] = useState('All');
  const [onlyMine, setOnlyMine] = useState(false);
  const [busy, setBusy] = useState('');
  const user = getUser();
  const t = useT();

  const rooms = useMemo(() => ['All', ...Array.from(new Set((data?.items || []).map((i) => i.room)))], [data]);
  if (error && !data) return <Screen className="pad"><ErrorNote error={error} /><Link to="/">{t('back')}</Link></Screen>;
  if (!data) return <Loading />;

  const items = data.items.filter((i) => (room === 'All' || i.room === room) && (!onlyMine || i.mine > 0));
  const pct = data.stats.totalQty ? Math.round((data.stats.claimedQty / data.stats.totalQty) * 100) : 0;
  const max = data.event.maxPerGuest || 0;

  async function toggle(item: Item) {
    setBusy(item.id); setError('');
    try {
      const updated = item.mine > 0 ? await unclaim(eventId!, item) : await claim(eventId!, item, item.qty > 1 ? Math.min(1, item.remaining) : 1);
      setData((d) => d && { ...d, items: d.items.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)) });
      reload();
    } catch (e) { setError((e as Error).message); reload(); } finally { setBusy(''); }
  }

  return (
    <Screen>
      <div className="top">
        <div className="row between">
          <div>
            <p className="small muted" style={{ margin: 0 }}>{t('hi', { name: user?.name || '' })}</p>
            <h1 style={{ fontSize: 26, marginTop: 2 }}>{data.event.title}</h1>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <LangSwitch />
            {data.canManage && <Link to={`/admin/e/${eventId}`} className="round-btn" aria-label={t('wl.manage')}><IconSettings size={20} /></Link>}
          </div>
        </div>
        <div className="card stack" style={{ gap: 8 }}>
          <div className="row between small"><b>{t('wl.picked', { claimed: data.stats.claimedQty, total: data.stats.totalQty })}</b><span className="muted">{max > 0 ? t('wl.budget', { spent: Math.round(data.stats.spent), max }) : t('wl.yourPicks', { n: data.stats.mine })}</span></div>
          <div className="progress"><div style={{ width: `${pct}%` }} /></div>
        </div>
        {rooms.length > 2 && (
          <div className="chips">
            {rooms.map((r) => <button key={r} className={`chip ${room === r ? 'on' : ''}`} onClick={() => setRoom(r)}>{r === 'All' ? t('wl.all') : r}</button>)}
          </div>
        )}
        <ErrorNote error={error} />
      </div>

      <div className="list grow">
        {items.length === 0 && <p className="muted" style={{ textAlign: 'center', padding: 24 }}>{onlyMine ? t('wl.emptyMine') : t('wl.empty')}</p>}
        {items.map((it) => {
          const taken = it.remaining === 0 && it.mine === 0;
          const pricey = !taken && it.mine === 0 && voucherOnly(it.price, max);
          const meta = taken ? t('wl.alreadyPicked')
            : pricey ? `${it.price} · ${t('wl.overLimit', { max })}`
            : it.mine > 0 ? `${it.price ? it.price + ' · ' : ''}${it.qty > 1 ? t('wl.youPicked', { n: it.mine }) : t('wl.pickedByYou')}`
            : it.qty > 1 ? `${it.price ? it.price + ' · ' : ''}${t('wl.left', { remaining: it.remaining, qty: it.qty })}` : it.price;
          return (
            <div key={it.id} className={`item ${taken ? 'taken' : ''}`}>
              <Link to={`/e/${eventId}/item/${it.id}`} aria-label={it.name}><Thumb src={it.image} seed={it.id} /></Link>
              <div className="info">
                <span className="eyebrow">{it.room}</span>
                <Link to={`/e/${eventId}/item/${it.id}`} className="name">{it.name}</Link>
                <span className="small muted">{meta}</span>
              </div>
              {pricey
                ? <Link to={`/e/${eventId}/vouchers`} className="pick" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>{t('wl.voucher')}</Link>
                : it.qty > 1 && it.mine === 0 && !taken
                ? <Link to={`/e/${eventId}/item/${it.id}`} className="pick" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>{t('wl.pick')}</Link>
                : <button className={`pick ${taken ? 'taken' : it.mine > 0 ? 'mine' : ''}`} disabled={taken || busy === it.id} onClick={() => toggle(it)}>
                    {taken ? t('wl.taken') : busy === it.id ? '…' : it.mine > 0 ? t('wl.undo') : t('wl.pick')}
                  </button>}
            </div>
          );
        })}
        {data.stores.length > 0 && (
          <Link to={`/e/${eventId}/vouchers`} className="dashed" style={{ marginTop: 6 }}>
            <IconGift size={24} style={{ color: 'var(--green)' }} />
            <span className="grow" style={{ fontSize: 14 }}><b>{t('wl.cantFind')}</b><br /><span className="muted">{t('wl.voucherInstead')}</span></span>
            <span aria-hidden="true" className="muted">›</span>
          </Link>
        )}
      </div>

      <nav className="tabbar">
        <button className={!onlyMine ? 'on' : ''} onClick={() => setOnlyMine(false)}><IconHome />{t('wl.tabList')}</button>
        {data.stores.length > 0 && <Link to={`/e/${eventId}/vouchers`}><IconGift />{t('wl.tabVouchers')}</Link>}
        <button className={onlyMine ? 'on' : ''} onClick={() => setOnlyMine(true)}><IconCheck />{t('wl.tabMine')}</button>
      </nav>
    </Screen>
  );
}
