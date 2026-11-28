import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, uploadPhoto, type Store } from '../api';
import { BackButton, ErrorNote, Loading, Screen, Thumb } from '../ui';
import { useEventData } from './Wishlist';

interface AdminData {
  guests: { name: string; email: string; joinedAt: string }[];
  vouchers: { id: string; store: string; amount: string; message?: string; name?: string; createdAt: string }[];
}
const SUGGESTED: Omit<Store, 'id'>[] = [
  { name: 'IKEA', url: 'https://www.ikea.com/ch/', hint: 'Furniture & home' },
  { name: 'Galaxus', url: 'https://www.galaxus.ch/', hint: 'Electronics & more' },
  { name: 'Micasa', url: 'https://www.micasa.ch/', hint: 'Furniture' },
  { name: 'Pfister', url: 'https://www.pfister.ch/', hint: 'Furniture & decor' },
  { name: 'Manor', url: 'https://www.manor.ch/', hint: 'Department store' },
  { name: 'Coop', url: 'https://www.coop.ch/', hint: 'Household' },
];

export default function AdminEvent() {
  const { eventId } = useParams();
  const { data, error, setError, reload } = useEventData(eventId);
  const [admin, setAdmin] = useState<AdminData | null>(null);
  const [form, setForm] = useState({ title: '', address: '', welcome: '', showClaimers: false });
  const [photos, setPhotos] = useState<string[]>([]);
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [store, setStore] = useState({ name: '', url: '', hint: '' });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!data) return;
    setForm({ title: data.event.title, address: data.event.address || '', welcome: data.event.welcome || '', showClaimers: !!data.event.showClaimers });
    setPhotos(data.event.splashPhotos);
  }, [data?.event.id, data?.event.showClaimers]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api<AdminData>('GET', `/events/${eventId}/admin`).then(setAdmin).catch(() => {}); }, [eventId, data?.event.showClaimers]);

  if (!data) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  if (!data.canManage) return <Screen className="pad"><p>Only the list owner can manage this list.</p></Screen>;
  const inviteUrl = `${location.origin}/i/${data.event.inviteCode}`;

  async function run(fn: () => Promise<unknown>, msg = '') {
    setBusy(true); setError(''); setSaved('');
    try { await fn(); if (msg) setSaved(msg); reload(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const saveSettings = (e: FormEvent) => { e.preventDefault(); run(() => api('PATCH', `/events/${eventId}`, { ...form, splashPhotos: photos }), 'Saved'); };
  async function addPhoto(file?: File) {
    if (!file) return;
    await run(async () => {
      const url = await uploadPhoto(eventId!, file);
      const next = [...photos, url].slice(0, 4);
      setPhotos(next);
      await api('PATCH', `/events/${eventId}`, { splashPhotos: next });
    }, 'Photo added');
  }
  async function removePhoto(i: number) {
    const next = photos.filter((_, j) => j !== i);
    setPhotos(next);
    await run(() => api('PATCH', `/events/${eventId}`, { splashPhotos: next }));
  }
  const addStore = (s: Omit<Store, 'id'>) => run(() => api('POST', `/events/${eventId}/stores`, s));
  async function share() {
    const text = `We'd love your help filling our new home — pick something from our wishlist: ${inviteUrl}`;
    if (navigator.share) { try { await navigator.share({ title: data!.event.title, text, url: inviteUrl }); return; } catch { /* cancelled */ } }
    await navigator.clipboard?.writeText(inviteUrl);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  const missingSuggested = SUGGESTED.filter((s) => !data.stores.some((x) => x.name.toLowerCase() === s.name.toLowerCase()));

  return (
    <Screen>
      <div className="top">
        <div className="row">
          <BackButton to={`/e/${eventId}`} label="Back to the list" />
          <div className="grow">
            <span className="admin-badge">ADMIN</span>
            <h1 style={{ fontSize: 22, marginTop: 6 }}>{data.event.title}</h1>
          </div>
        </div>
        <div className="card row between small"><span><b>{data.stats.claimedQty}</b> of {data.stats.totalQty} picked</span><span>{admin?.guests.length ?? 0} guests · {admin?.vouchers.length ?? 0} vouchers</span></div>
        <ErrorNote error={error} />
        {saved && <p className="small" style={{ color: 'var(--green)', margin: 0 }} role="status">{saved}</p>}
      </div>

      <div className="pad stack" style={{ gap: 28, paddingTop: 4 }}>
        <section className="section">
          <h2>Invite link</h2>
          <div className="copy">
            <input className="input" readOnly value={inviteUrl} aria-label="Invite link" onFocus={(e) => e.target.select()} />
            <button className="btn sm" onClick={share}>{copied ? 'Copied' : 'Share'}</button>
          </div>
          <p className="tiny" style={{ margin: 0 }}>Send this in your family WhatsApp group. Anyone with the link can join after logging in with their email.</p>
        </section>

        <section className="section">
          <div className="row between"><h2>Items ({data.items.length})</h2><Link to={`/admin/e/${eventId}/item/new`} className="btn sm">+ Add item</Link></div>
          {data.items.map((it) => (
            <Link key={it.id} to={`/admin/e/${eventId}/item/${it.id}`} className="item" style={{ textDecoration: 'none', color: 'var(--ink)' }}>
              <Thumb src={it.image} seed={it.id} size={56} />
              <div className="info">
                <span className="name">{it.name}</span>
                <span className="small muted">{it.room}{it.price ? ` · ${it.price}` : ''} · {it.claimedQty}/{it.qty} picked</span>
                {it.claimers?.length ? <span className="tiny">by {it.claimers.map((c) => `${c.name}${it.qty > 1 ? ` (${c.qty})` : ''}`).join(', ')}</span> : null}
              </div>
              <span className="muted" aria-hidden="true">›</span>
            </Link>
          ))}
        </section>

        <form className="section" onSubmit={saveSettings}>
          <h2>Settings</h2>
          <div className="field"><label className="lbl" htmlFor="et">Title</label><input id="et" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={80} required /></div>
          <div className="field"><label className="lbl" htmlFor="ew">Welcome text (login & splash)</label><textarea id="ew" className="input" rows={2} value={form.welcome} onChange={(e) => setForm({ ...form, welcome: e.target.value })} maxLength={300} placeholder="Thanks for helping us turn our new place into a home." /></div>
          <div className="field"><label className="lbl" htmlFor="ea">Delivery address (shown to guests after they pick)</label><textarea id="ea" className="input" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} maxLength={300} /></div>
          <label className="switch card">
            <span><b>Show me who picked what</b><br /><span className="small muted">Off = surprise mode. Guests never see each other's names.</span></span>
            <input type="checkbox" checked={form.showClaimers} onChange={(e) => setForm({ ...form, showClaimers: e.target.checked })} />
          </label>
          <button className="btn" disabled={busy}>Save settings</button>
        </form>

        <section className="section">
          <h2>Splash photos</h2>
          <p className="tiny" style={{ margin: 0 }}>Your faces for the welcome animation — up to 4, square photos look best.</p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {photos.map((p, i) => (
              <div key={p} style={{ position: 'relative' }}>
                <img src={p} alt={`Splash photo ${i + 1}`} style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover' }} />
                <button className="round-btn" style={{ position: 'absolute', top: -8, right: -8, width: 28, height: 28, border: '1px solid var(--line)' }} aria-label={`Remove photo ${i + 1}`} onClick={() => removePhoto(i)}>×</button>
              </div>
            ))}
            {photos.length < 4 && (
              <label className="dashed" style={{ width: 72, height: 72, borderRadius: '50%', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
                <span style={{ fontSize: 24 }} aria-hidden="true">+</span>
                <input type="file" accept="image/*" style={{ display: 'none' }} aria-label="Add splash photo" onChange={(e) => addPhoto(e.target.files?.[0])} />
              </label>
            )}
          </div>
          <Link to={`/e/${eventId}/welcome`} className="small">Preview the splash →</Link>
        </section>

        <section className="section">
          <h2>Voucher stores</h2>
          {data.stores.map((s) => (
            <div key={s.id} className="card row between">
              <span><b>{s.name}</b><br /><span className="tiny">{s.url}</span></span>
              <button className="btn ghost sm" onClick={() => run(() => api('DELETE', `/events/${eventId}/stores/${s.id}`))}>Remove</button>
            </div>
          ))}
          {missingSuggested.length > 0 && (
            <div className="chips wrap">
              {missingSuggested.map((s) => <button key={s.name} className="chip" disabled={busy} onClick={() => addStore(s)}>+ {s.name}</button>)}
            </div>
          )}
          <form className="card stack" onSubmit={(e) => { e.preventDefault(); addStore(store).then(() => setStore({ name: '', url: '', hint: '' })); }}>
            <span className="lbl">Add another store</span>
            <input className="input" placeholder="Store name" aria-label="Store name" value={store.name} onChange={(e) => setStore({ ...store, name: e.target.value })} required maxLength={40} />
            <input className="input" placeholder="Gift card page link (https://…)" aria-label="Gift card page link" value={store.url} onChange={(e) => setStore({ ...store, url: e.target.value })} required type="url" />
            <input className="input" placeholder="Short hint, e.g. Garden & plants" aria-label="Hint" value={store.hint} onChange={(e) => setStore({ ...store, hint: e.target.value })} maxLength={60} />
            <button className="btn secondary" disabled={busy}>Add store</button>
          </form>
        </section>

        <section className="section">
          <h2>Vouchers received</h2>
          {!admin?.vouchers.length && <p className="small muted" style={{ margin: 0 }}>None yet.</p>}
          {admin?.vouchers.map((v) => (
            <div key={v.id} className="card small"><b>{v.amount} {v.store}</b>{v.name ? ` from ${v.name}` : ''}{v.message ? <><br /><span className="muted">“{v.message}”</span></> : null}</div>
          ))}
        </section>

        <section className="section" style={{ paddingBottom: 32 }}>
          <h2>Guests ({admin?.guests.length ?? 0})</h2>
          {admin?.guests.map((g) => <div key={g.email} className="small">{g.name} <span className="muted">· {g.email}</span></div>)}
        </section>
      </div>
    </Screen>
  );
}
