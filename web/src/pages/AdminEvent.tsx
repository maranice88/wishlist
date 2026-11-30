import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fmtPrice, priceNum, uploadPhoto, voucherOnly, type Store } from '../api';
import { BackButton, ErrorNote, Loading, Screen, Thumb } from '../ui';
import { tintFor } from './Wishlist';
import { useEventData } from './Wishlist';
import { t, useT } from '../i18n';

interface GuestLinkRow { id: string; name: string; message: string; url: string; createdAt: string; openedAt: string; revoked: boolean }
interface AdminData {
  links: GuestLinkRow[];
  guests: { name: string; email: string; joinedAt: string }[];
  vouchers: { id: string; store: string; amount: string; message?: string; name?: string; createdAt: string }[];
}
const SUGGESTED = (): Omit<Store, 'id'>[] => [
  { name: 'IKEA', url: 'https://www.ikea.com/ch/', hint: t('hint.furnitureHome') },
  { name: 'Galaxus', url: 'https://www.galaxus.ch/', hint: t('hint.electronics') },
  { name: 'Micasa', url: 'https://www.micasa.ch/', hint: t('hint.furniture') },
  { name: 'Pfister', url: 'https://www.pfister.ch/', hint: t('hint.furnitureDecor') },
  { name: 'Manor', url: 'https://www.manor.ch/', hint: t('hint.department') },
  { name: 'Coop', url: 'https://www.coop.ch/', hint: t('hint.household') },
];

export default function AdminEvent() {
  const { eventId } = useParams();
  const { data, error, setError, reload } = useEventData(eventId);
  const [admin, setAdmin] = useState<AdminData | null>(null);
  const [form, setForm] = useState({ title: '', address: '', welcome: '', showClaimers: false, maxPerGuest: '200' });
  const [photos, setPhotos] = useState<string[]>([]);
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [store, setStore] = useState({ name: '', url: '', hint: '' });
  const [copied, setCopied] = useState(false);
  const [guest, setGuest] = useState({ name: '', message: '' });
  const [sharedId, setSharedId] = useState('');
  const t = useT();

  useEffect(() => {
    if (!data) return;
    setForm({ title: data.event.title, address: data.event.address || '', welcome: data.event.welcome || '', showClaimers: !!data.event.showClaimers, maxPerGuest: String(data.event.maxPerGuest || 0) });
    setPhotos(data.event.splashPhotos);
  }, [data?.event.id, data?.event.showClaimers]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api<AdminData>('GET', `/events/${eventId}/admin`).then(setAdmin).catch(() => {}); }, [eventId, data?.event.showClaimers]);

  if (!data) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  if (!data.canManage) return <Screen className="pad"><p>{t('a.ownerOnly')}</p></Screen>;
  const inviteUrl = `${location.origin}/i/${data.event.inviteCode}`;

  async function run(fn: () => Promise<unknown>, msg = '') {
    setBusy(true); setError(''); setSaved('');
    try { await fn(); if (msg) setSaved(msg); reload(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const saveSettings = (e: FormEvent) => { e.preventDefault(); run(() => api('PATCH', `/events/${eventId}`, { ...form, showClaimers: data!.event.showClaimers, maxPerGuest: Math.max(0, Math.round(Number(form.maxPerGuest) || 0)), splashPhotos: photos }), t('a.saved')); };
  async function addPhoto(file?: File) {
    if (!file) return;
    await run(async () => {
      const url = await uploadPhoto(eventId!, file);
      const next = [...photos, url].slice(0, 4);
      setPhotos(next);
      await api('PATCH', `/events/${eventId}`, { splashPhotos: next });
    }, t('a.photoAdded'));
  }
  async function removePhoto(i: number) {
    const next = photos.filter((_, j) => j !== i);
    setPhotos(next);
    await run(() => api('PATCH', `/events/${eventId}`, { splashPhotos: next }));
  }
  const addStore = (s: Omit<Store, 'id'>) => run(() => api('POST', `/events/${eventId}/stores`, s));
  async function share() {
    const text = t('a.shareText', { url: inviteUrl });
    if (navigator.share) { try { await navigator.share({ title: data!.event.title, text, url: inviteUrl }); return; } catch { /* cancelled */ } }
    await navigator.clipboard?.writeText(inviteUrl);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  const loadAdmin = () => api<AdminData>('GET', `/events/${eventId}/admin`).then(setAdmin).catch(() => {});
  async function shareGuest(g: GuestLinkRow) {
    const text = t('a.shareGuest', { name: g.name, url: g.url });
    if (navigator.share) { try { await navigator.share({ text }); return; } catch { /* cancelled */ } }
    await navigator.clipboard?.writeText(g.url);
    setSharedId(g.id); setTimeout(() => setSharedId(''), 2000);
  }
  const missingSuggested = SUGGESTED().filter((s) => !data.stores.some((x) => x.name.toLowerCase() === s.name.toLowerCase()));

  return (
    <Screen>
      <div className="top">
        <div className="row between">
          <div className="row">
            <BackButton to={`/e/${eventId}`} label={t('a.back')} />
            <div className="stack" style={{ gap: 0 }}>
              <span className="tiny">{t('a.ownerView')}</span>
              <h1 style={{ fontSize: 22 }}>{data.event.title}</h1>
            </div>
          </div>
          <Link to={`/admin/e/${eventId}/item/new`} className="btn dark sm" style={{ gap: 6 }}>+ {t('a.item')}</Link>
        </div>
        <div className="grid3">
          <div className="tile green"><b>{data.stats.claimedQty}<small>/{data.stats.totalQty}</small></b><span>{t('a.giftsPicked')}</span></div>
          <div className="tile"><b>{admin?.guests.length ?? 0}</b><span>{t('a.guestsJoined')}</span></div>
          <div className="tile"><b>{Math.round((admin?.vouchers || []).reduce((a, v) => a + priceNum(v.amount), 0))}</b><span>{t('a.chfVouchers')}</span></div>
        </div>
        <div className="card row between">
          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <b style={{ fontSize: 14 }}>{t('a.surprise')}</b>
            <span className="tiny">{data.event.showClaimers ? t('a.surpriseOff') : t('a.surpriseOn')}</span>
          </div>
          <button type="button" className={`toggle ${data.event.showClaimers ? '' : 'on'}`} role="switch" aria-checked={!data.event.showClaimers} aria-label={t('a.surprise')} disabled={busy}
            onClick={() => run(() => api('PATCH', `/events/${eventId}`, { showClaimers: !data.event.showClaimers }))} />
        </div>
        <div className="card row" style={{ border: '1px dashed #B9C9BF', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--green-soft)', color: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }} aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></svg>
          </div>
          <div className="stack grow" style={{ gap: 2, minWidth: 0 }}>
            <b style={{ fontSize: 14 }}>{t('a.invite')}</b>
            <input className="tiny" readOnly value={inviteUrl} aria-label={t('a.invite')} onFocus={(e) => e.target.select()} style={{ border: 0, background: 'none', padding: 0, width: '100%', fontFamily: 'inherit' }} />
          </div>
          <button className="btn sm" style={{ height: 36, padding: '0 12px', fontSize: 13 }} onClick={share}>{copied ? t('a.copied') : t('a.share')}</button>
        </div>
        <ErrorNote error={error} />
        {saved && <p className="small" style={{ color: 'var(--green)', margin: 0 }} role="status">{saved}</p>}
      </div>

      <div className="pad stack" style={{ gap: 28, paddingTop: 4 }}>
        <section className="section">
          <h2>{t('a.links')}</h2>
          <p className="tiny" style={{ margin: 0 }}>{t('a.linksHint')}</p>
          {admin?.links.map((g) => (
            <div key={g.id} className="card stack" style={{ gap: 8, opacity: g.revoked ? 0.6 : 1 }}>
              <div className="row between">
                <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                  <b style={{ fontSize: 15 }}>{g.name}</b>
                  <span className="tiny">{g.revoked ? t('a.revoked') : g.openedAt ? `${t('a.opened')} · ${new Date(g.openedAt).toLocaleDateString()}` : t('a.notOpened')}{g.message ? ` · “${g.message}”` : ''}</span>
                </div>
                {!g.revoked && <button className="btn sm" style={{ height: 36, padding: '0 12px', fontSize: 13 }} onClick={() => shareGuest(g)}>{sharedId === g.id ? t('a.copied') : t('a.share')}</button>}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="chip" disabled={busy} onClick={() => run(async () => { await api('POST', `/events/${eventId}/guests/${g.id}/rotate`); await loadAdmin(); })}>{t('a.newLink')}</button>
                {!g.revoked && <button className="chip" disabled={busy} style={{ color: 'var(--red)' }} onClick={() => run(async () => { await api('DELETE', `/events/${eventId}/guests/${g.id}`); await loadAdmin(); })}>{t('a.revoke')}</button>}
              </div>
            </div>
          ))}
          {admin && admin.links.length === 0 && <p className="small muted" style={{ margin: 0 }}>{t('a.noLinks')}</p>}
          <form className="card stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('POST', `/events/${eventId}/guests`, guest); setGuest({ name: '', message: '' }); await loadAdmin(); }); }}>
            <div className="field"><label className="lbl" htmlFor="gn">{t('a.guestName')}</label><input id="gn" className="input" value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })} required maxLength={60} /></div>
            <div className="field"><label className="lbl" htmlFor="gm">{t('a.guestMsg')}</label><textarea id="gm" className="input" rows={2} value={guest.message} onChange={(e) => setGuest({ ...guest, message: e.target.value })} maxLength={300} placeholder={t('a.guestMsgPh')} /></div>
            <button className="btn secondary" disabled={busy}>{t('a.createLink')}</button>
          </form>
        </section>

        <section className="section">
          <h2>{t('a.items', { n: data.items.length })}</h2>
          {data.items.map((it) => {
            const pricey = voucherOnly(it.price, data.event.maxPerGuest || 0);
            const full = it.claimedQty >= it.qty;
            return (
              <Link key={it.id} to={`/admin/e/${eventId}/item/${it.id}`} className="item" style={{ textDecoration: 'none', color: 'var(--ink)' }}>
                <div style={{ width: 44, height: 44, borderRadius: 10, background: tintFor(it.id), overflow: 'hidden', flexShrink: 0 }}>{it.image ? <Thumb src={it.image} seed={it.id} size={44} /> : null}</div>
                <div className="info">
                  <span className="name" style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{it.name}</span>
                  <span className="tiny">{it.price ? `${fmtPrice(it.price)} · ` : ''}{it.room}{it.priority === 3 ? ` · ${t('prio.3')}` : ''}{pricey ? ` · ${t('a.aboveLimit', { max: data.event.maxPerGuest })}` : ''}</span>
                  {it.claimers?.length ? <span className="tiny">{t('a.by', { names: it.claimers.map((c) => `${c.name}${it.qty > 1 ? ` (${c.qty})` : ''}`).join(', ') })}</span> : null}
                </div>
                {pricey ? <span className="pill">{t('a.voucherOnly')}</span>
                  : full ? <span className="pill soft">{t('a.pickedPill')}</span>
                  : it.claimedQty > 0 ? <span className="pill gold">{it.claimedQty}/{it.qty}</span>
                  : <span className="pill">{t('a.open')}</span>}
              </Link>
            );
          })}
        </section>

        <form className="section" onSubmit={saveSettings}>
          <h2>{t('a.more')}</h2>
          <div className="field"><label className="lbl" htmlFor="et">{t('a.title')}</label><input id="et" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={80} required /></div>
          <div className="field"><label className="lbl" htmlFor="ew">{t('a.welcome')}</label><textarea id="ew" className="input" rows={2} value={form.welcome} onChange={(e) => setForm({ ...form, welcome: e.target.value })} maxLength={300} placeholder={t('a.welcomePh')} /></div>
          <div className="field"><label className="lbl" htmlFor="ea">{t('a.address')}</label><textarea id="ea" className="input" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} maxLength={300} /></div>
          <div className="field"><label className="lbl" htmlFor="emax">{t('a.maxPerGuest')}</label><input id="emax" className="input" type="number" inputMode="numeric" min={0} max={100000} step={10} value={form.maxPerGuest} onChange={(e) => setForm({ ...form, maxPerGuest: e.target.value })} /><span className="small muted">{t('a.maxHint')}</span></div>
          <button className="btn" disabled={busy}>{t('a.saveSettings')}</button>
        </form>

        <section className="section">
          <h2>{t('a.splash')}</h2>
          <p className="tiny" style={{ margin: 0 }}>{t('a.splashHint')}</p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {photos.map((p, i) => (
              <div key={p} style={{ position: 'relative' }}>
                <img src={p} alt={t('a.photoN', { n: i + 1 })} style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover' }} />
                <button className="round-btn" style={{ position: 'absolute', top: -8, right: -8, width: 28, height: 28, border: '1px solid var(--line)' }} aria-label={t('a.removePhoto', { n: i + 1 })} onClick={() => removePhoto(i)}>×</button>
              </div>
            ))}
            {photos.length < 4 && (
              <label className="dashed" style={{ width: 72, height: 72, borderRadius: '50%', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
                <span style={{ fontSize: 24 }} aria-hidden="true">+</span>
                <input type="file" accept="image/*" style={{ display: 'none' }} aria-label={t('a.addPhoto')} onChange={(e) => addPhoto(e.target.files?.[0])} />
              </label>
            )}
          </div>
          <Link to={`/e/${eventId}/welcome`} className="small">{t('a.preview')}</Link>
        </section>

        <section className="section">
          <h2>{t('a.stores')}</h2>
          {data.stores.map((s) => (
            <div key={s.id} className="card row between">
              <span><b>{s.name}</b><br /><span className="tiny">{s.url}</span></span>
              <button className="btn ghost sm" onClick={() => run(() => api('DELETE', `/events/${eventId}/stores/${s.id}`))}>{t('a.remove')}</button>
            </div>
          ))}
          {missingSuggested.length > 0 && (
            <div className="chips wrap">
              {missingSuggested.map((s) => <button key={s.name} className="chip" disabled={busy} onClick={() => addStore(s)}>+ {s.name}</button>)}
            </div>
          )}
          <form className="card stack" onSubmit={(e) => { e.preventDefault(); addStore(store).then(() => setStore({ name: '', url: '', hint: '' })); }}>
            <span className="lbl">{t('a.addStoreTitle')}</span>
            <input className="input" placeholder={t('a.storeName')} aria-label={t('a.storeName')} value={store.name} onChange={(e) => setStore({ ...store, name: e.target.value })} required maxLength={40} />
            <input className="input" placeholder={t('a.storeUrl')} aria-label={t('a.storeUrl')} value={store.url} onChange={(e) => setStore({ ...store, url: e.target.value })} required type="url" />
            <input className="input" placeholder={t('a.storeHint')} aria-label={t('a.storeHint')} value={store.hint} onChange={(e) => setStore({ ...store, hint: e.target.value })} maxLength={60} />
            <button className="btn secondary" disabled={busy}>{t('a.addStore')}</button>
          </form>
        </section>

        <section className="section">
          <h2>{t('a.vouchers')}</h2>
          {!admin?.vouchers.length && <p className="small muted" style={{ margin: 0 }}>{t('a.none')}</p>}
          {admin?.vouchers.map((v) => (
            <div key={v.id} className="card small"><b>{v.amount} {v.store}</b>{v.name ? ` ${t('a.from', { name: v.name })}` : ''}{v.message ? <><br /><span className="muted">“{v.message}”</span></> : null}</div>
          ))}
        </section>

        <section className="section" style={{ paddingBottom: 32 }}>
          <h2>{t('a.guests', { n: admin?.guests.length ?? 0 })}</h2>
          {admin?.guests.map((g) => <div key={g.email} className="small">{g.name} <span className="muted">· {g.email}</span></div>)}
        </section>
      </div>
    </Screen>
  );
}
