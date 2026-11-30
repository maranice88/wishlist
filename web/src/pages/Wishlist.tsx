import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, fmtPrice, getUser, logout, priceNum, voucherOnly, type EventData, type Item } from '../api';
import { ErrorNote, IconCheck, IconGift, IconHome, IconLogout, IconPhoto, IconSettings, LangSwitch, Loading, Screen, Sheet } from '../ui';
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

const TINTS = ['#E6EEE9', '#F1E8DC', '#E3E6EC', '#ECE9E3', '#E9E1D3', '#DDE3EC'];
export const tintFor = (seed: string) => TINTS[[...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];

/** Budget ring: spent/max in gold when a limit is set, otherwise picked/total in white. */
function Ring({ value, max, label, sub }: { value: number; max: number; label: string; sub: string }) {
  const r = 31, c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div className="ring" role="img" aria-label={`${label} ${sub}`}>
      <svg viewBox="0 0 72 72" width="72" height="72" aria-hidden="true">
        <circle cx="36" cy="36" r={r} fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.28)" strokeWidth="6" />
        {pct > 0 && <circle className="glow" cx="36" cy="36" r={r} fill="none" stroke="var(--gold)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${pct * c} ${c}`} transform="rotate(-90 36 36)" />}
      </svg>
      <div className="in"><b>{label}</b><span>{sub}</span></div>
    </div>
  );
}

/** The limit is a quiet guardrail: this is the only place guests ever see it, and it never asks them to spend more. */
export function LimitSheet({ open, onClose, max }: { open: boolean; onClose: () => void; max: number }) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t('lim.title', { max })} actions={<button className="btn block" onClick={onClose}>{t('lim.ok')}</button>}>
      {t('lim.body', { max })}
    </Sheet>
  );
}

export default function Wishlist() {
  const { eventId } = useParams();
  const nav = useNavigate();
  const { data, setData, error, setError, reload } = useEventData(eventId);
  const [room, setRoom] = useState('All');
  const [onlyMine, setOnlyMine] = useState(false);
  const [busy, setBusy] = useState('');
  const [limitSheet, setLimitSheet] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const user = getUser();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 230);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const t = useT();

  const rooms = useMemo(() => {
    const counts = new Map<string, number>();
    (data?.items || []).forEach((i) => counts.set(i.room, (counts.get(i.room) || 0) + 1));
    return [['All', data?.items.length || 0] as [string, number], ...Array.from(counts.entries())];
  }, [data]);
  if (error && !data) return <Screen className="pad"><ErrorNote error={error} /><Link to="/">{t('back')}</Link></Screen>;
  if (!data) return <Loading />;

  const items = data.items.filter((i) => (room === 'All' || i.room === room) && (!onlyMine || i.mine > 0));
  const max = data.event.maxPerGuest || 0;
  const photo = data.event.splashPhotos[0];
  const owner = data.event.title;
  const pct = data.stats.totalQty ? Math.round((data.stats.claimedQty / data.stats.totalQty) * 100) : 0;

  const left = Math.max(0, Math.round(max - data.stats.spent));
  async function toggle(item: Item) {
    if (item.mine === 0 && max > 0) {
      const unit = priceNum(item.price);
      if (unit > 0 && unit > left) { setLimitSheet(true); return; }
    }
    setBusy(item.id); setError('');
    try {
      const updated = item.mine > 0 ? await unclaim(eventId!, item) : await claim(eventId!, item, 1);
      setData((d) => d && { ...d, items: d.items.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)) });
      reload();
    } catch (e) {
      if (/limit/i.test((e as Error).message)) setLimitSheet(true); else setError((e as Error).message);
      reload();
    } finally { setBusy(''); }
  }

  return (
    <Screen>
      <LimitSheet open={limitSheet} onClose={() => setLimitSheet(false)} max={max} />
      <header className="photo-head">
        {photo && <img src={photo} alt="" />}
        <div className="scrim" />
        <div className="bar">
          <span className="pill glass" style={{ color: '#fff', letterSpacing: '.04em', textTransform: 'uppercase', padding: '6px 10px', fontSize: 12 }}>{t(`type.${data.event.type}`)}</span>
          <div className="row" style={{ gap: 8 }}>
            <LangSwitch className="glass" />
            {data.canManage && <Link to={`/admin/e/${eventId}`} className="round-btn glass" style={{ width: 36, height: 36 }} aria-label={t('wl.manage')}><IconSettings size={18} /></Link>}
            <button type="button" className="round-btn glass" style={{ width: 36, height: 36 }} aria-label={t('logout')} title={t('logout')} onClick={() => { logout(); nav('/login', { replace: true }); }}><IconLogout size={18} /></button>
          </div>
        </div>
        <div className="foot">
          <div className="stack" style={{ gap: 4, minWidth: 0 }}>
            <span className="sub">{t('hi', { name: user?.name || '' })}</span>
            <h1>{owner}</h1>
            <span className="sub" style={{ marginTop: 4 }}>{t('wl.summary', { claimed: data.stats.claimedQty, total: data.stats.totalQty })}</span>
          </div>
          <Ring value={data.stats.mine} max={Math.max(1, data.items.length)} label={String(data.stats.mine)} sub={t('wl.myPicks')} />
        </div>
      </header>

      <div className={`stick ${scrolled ? 'on' : ''}`}>
        <div className="stick-title">
          <b>{owner}</b>
          <span className="pill soft">{pct}% · {data.stats.claimedQty}/{data.stats.totalQty}</span>
        </div>
        {rooms.length > 2 && (
          <div className="chips">
            {rooms.map(([r, n]) => <button key={r} className={`chip ${room === r ? 'on' : ''}`} onClick={() => setRoom(r)}>{r === 'All' ? t('wl.all') : r} · {n}</button>)}
          </div>
        )}
      </div>
      {error && <div style={{ padding: '10px 20px 0' }}><ErrorNote error={error} /></div>}

      <div className="cards grow">
        {items.length === 0 && <p className="muted" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 24 }}>{onlyMine ? t('wl.emptyMine') : t('wl.empty')}</p>}
        {items.map((it) => {
          const taken = it.remaining === 0 && it.mine === 0;
          const pricey = !taken && it.mine === 0 && voucherOnly(it.price, max);
          const href = `/e/${eventId}/item/${it.id}`;
          const badge = taken ? <span className="pill white">{t('wl.alreadyPicked')}</span>
            : it.mine > 0 ? <span className="pill green"><IconCheck size={10} strokeWidth={3} />{t('wl.yours')}</span>
            : it.priority === 3 ? <span className="pill dark">{t('prio.3')}</span>
            : it.qty > 1 ? <span className="pill white">{t('wl.left', { remaining: it.remaining, qty: it.qty })}</span> : null;
          return (
            <article key={it.id} className={`pcard ${taken ? 'taken' : ''} ${it.mine > 0 ? 'mine' : ''}`}>
              <Link to={href} className="img" style={{ background: tintFor(it.id) }} aria-label={it.name}>
                {it.image ? <img src={it.image} alt="" loading="lazy" /> : <IconPhoto size={40} style={{ opacity: 0.35, color: 'var(--green)' }} />}
                {badge}
              </Link>
              <div className="body">
                <div className="meta">
                  <span className="eyebrow">{it.room}</span>
                  <Link to={href} className="name">{it.name}</Link>
                  {it.price && <span className="price">{fmtPrice(it.price)}{it.qty > 1 && <> <small>{t('wl.each')}</small></>}</span>}
                </div>
                {pricey
                  ? <button className="pick taken" disabled>{t('wl.voucher')}</button>
                  : it.qty > 1 && it.mine === 0 && !taken
                  ? <Link to={href} className="pick">{t('wl.pick')}</Link>
                  : <button className={`pick ${taken ? 'taken' : it.mine > 0 ? 'mine' : ''}`} disabled={taken || busy === it.id} onClick={() => toggle(it)}>
                      {taken ? t('wl.taken') : busy === it.id ? '…' : it.mine > 0 ? t('wl.undo') : t('wl.pick')}
                    </button>}
              </div>
            </article>
          );
        })}
        {data.stores.length > 0 && (
          <Link to={`/e/${eventId}/vouchers`} className="dashed" style={{ gridColumn: '1 / -1', marginTop: 4 }}>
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
