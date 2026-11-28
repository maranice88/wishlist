import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, uploadPhoto, type Link as ItemLink } from '../api';
import { BackButton, ErrorNote, IconPhoto, Loading, Screen } from '../ui';
import { useEventData } from './Wishlist';

const DEFAULT_ROOMS = ['Kitchen', 'Living', 'Bedroom', 'Bathroom', 'Entrance', 'Balcony'];
const PRIORITIES: [number, string][] = [[3, 'Top wish'], [2, 'Would love'], [1, 'Nice to have']];

export default function ItemForm() {
  const { eventId, itemId } = useParams();
  const isNew = itemId === 'new';
  const nav = useNavigate();
  const { data } = useEventData(eventId);
  const existing = data?.items.find((i) => i.id === itemId);
  const [f, setF] = useState({ name: '', price: '', room: 'Kitchen', qty: 1, priority: 2, note: '', image: '' });
  const [links, setLinks] = useState<ItemLink[]>([{ label: '', url: '' }]);
  const [customRoom, setCustomRoom] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (existing && !loaded) {
      setF({ name: existing.name, price: existing.price, room: existing.room, qty: existing.qty, priority: existing.priority, note: existing.note, image: existing.image });
      setLinks(existing.links.length ? existing.links : [{ label: '', url: '' }]);
      setLoaded(true);
    }
  }, [existing, loaded]);

  const rooms = useMemo(() => Array.from(new Set([...DEFAULT_ROOMS, ...(data?.items.map((i) => i.room) || []), ...(f.room ? [f.room] : [])])), [data, f.room]);
  if (!data) return <Loading />;
  if (!isNew && !existing) return <Screen className="pad"><p>Item not found.</p></Screen>;

  async function fetchDetails() {
    const url = links[0]?.url;
    if (!url) { setError('Paste a product link first'); return; }
    setBusy('fetch'); setError('');
    try {
      const { preview } = await api('POST', `/events/${eventId}/preview`, { url });
      setF((x) => ({ ...x, name: x.name || preview.title, price: x.price || preview.price, image: x.image || preview.image }));
      setLinks((l) => l.map((x, i) => (i === 0 && !x.label ? { ...x, label: preview.site } : x)));
    } catch (e) { setError(`${(e as Error).message}. You can still fill it in by hand.`); } finally { setBusy(''); }
  }
  async function onPhoto(file?: File) {
    if (!file) return;
    setBusy('photo'); setError('');
    try { const url = await uploadPhoto(eventId!, file); setF((x) => ({ ...x, image: url })); } catch (e) { setError((e as Error).message); } finally { setBusy(''); }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy('save'); setError('');
    const body = { ...f, links: links.filter((l) => l.url.trim()).map((l) => ({ label: l.label.trim(), url: l.url.trim() })) };
    try {
      if (isNew) await api('POST', `/events/${eventId}/items`, body);
      else await api('PUT', `/events/${eventId}/items/${itemId}`, body);
      nav(`/admin/e/${eventId}`);
    } catch (err) { setError((err as Error).message); } finally { setBusy(''); }
  }
  async function remove() {
    if (!confirm(existing?.claimedQty ? 'Someone already picked this. Delete it anyway?' : 'Delete this item?')) return;
    setBusy('delete');
    try { await api('DELETE', `/events/${eventId}/items/${itemId}`); nav(`/admin/e/${eventId}`); } catch (e) { setError((e as Error).message); setBusy(''); }
  }

  return (
    <Screen>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div className="top row" style={{ flexDirection: 'row' }}>
          <BackButton to={`/admin/e/${eventId}`} />
          <div>
            <span className="admin-badge">ADMIN</span>
            <h1 style={{ fontSize: 24, marginTop: 6 }}>{isNew ? 'Add item' : 'Edit item'}</h1>
          </div>
        </div>

        <div className="pad stack grow" style={{ paddingTop: 6 }}>
          <div className="field">
            <label className="lbl" htmlFor="link0">Product link</label>
            <div className="copy">
              <input id="link0" className="input" type="url" placeholder="https://www.galaxus.ch/…" value={links[0]?.url || ''} onChange={(e) => setLinks((l) => [{ ...l[0], url: e.target.value }, ...l.slice(1)])} />
              <button type="button" className="btn dark sm" style={{ height: 50 }} onClick={fetchDetails} disabled={busy === 'fetch'}>{busy === 'fetch' ? '…' : 'Fetch'}</button>
            </div>
            <span className="tiny">Paste a link — we fill in the photo, name and price where the shop allows it.</span>
          </div>

          <div className="photo-drop">
            {f.image ? <img src={f.image} alt="" style={{ width: 88, height: 88, borderRadius: 12, objectFit: 'cover', background: '#fff' }} />
              : <div style={{ width: 88, height: 88, borderRadius: 12, background: '#E9E1D3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IconPhoto size={28} style={{ opacity: 0.45 }} /></div>}
            <div className="stack" style={{ gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>Photo</span>
              <label className="btn secondary sm" style={{ cursor: 'pointer' }}>
                {busy === 'photo' ? 'Uploading…' : f.image ? 'Change photo' : 'Upload or take photo'}
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => onPhoto(e.target.files?.[0])} />
              </label>
              {f.image && <button type="button" className="btn ghost sm" style={{ height: 32, padding: 0 }} onClick={() => setF({ ...f, image: '' })}>Remove photo</button>}
            </div>
          </div>

          <div className="field"><label className="lbl" htmlFor="nm">Name</label><input id="nm" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={100} /></div>

          <div className="row" style={{ alignItems: 'flex-end' }}>
            <div className="field grow"><label className="lbl" htmlFor="pr">Approx. price</label><input id="pr" className="input" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="CHF 120" maxLength={40} /></div>
            <div className="field">
              <span className="lbl">Quantity</span>
              <div className="qty">
                <button type="button" aria-label="Decrease" onClick={() => setF({ ...f, qty: Math.max(1, f.qty - 1) })}>−</button>
                <span>{f.qty}</span>
                <button type="button" aria-label="Increase" onClick={() => setF({ ...f, qty: Math.min(100, f.qty + 1) })}>+</button>
              </div>
            </div>
          </div>

          <div className="field">
            <span className="lbl">Room</span>
            <div className="chips wrap">
              {rooms.map((r) => <button type="button" key={r} className={`chip ${f.room === r ? 'on' : ''}`} onClick={() => setF({ ...f, room: r })}>{r}</button>)}
            </div>
            <div className="copy">
              <input className="input" placeholder="Other room…" aria-label="New room name" value={customRoom} onChange={(e) => setCustomRoom(e.target.value)} maxLength={40} />
              <button type="button" className="btn secondary sm" style={{ height: 50 }} onClick={() => { if (customRoom.trim()) { setF({ ...f, room: customRoom.trim() }); setCustomRoom(''); } }}>Use</button>
            </div>
          </div>

          <div className="field">
            <span className="lbl">Priority</span>
            <div className="chips wrap">{PRIORITIES.map(([v, l]) => <button type="button" key={v} className={`chip ${f.priority === v ? 'on' : ''}`} onClick={() => setF({ ...f, priority: v })}>{l}</button>)}</div>
          </div>

          <div className="field"><label className="lbl" htmlFor="nt">Note for guests</label><textarea id="nt" className="input" rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={500} placeholder="Any colour is fine, black preferred" /></div>

          {links.slice(1).map((l, i) => (
            <div key={i} className="copy">
              <input className="input" type="url" placeholder="Another shop link (https://…)" aria-label={`Extra link ${i + 1}`} value={l.url} onChange={(e) => setLinks((ls) => ls.map((x, j) => (j === i + 1 ? { ...x, url: e.target.value } : x)))} />
              <button type="button" className="btn ghost sm" style={{ height: 50 }} onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i + 1))} aria-label="Remove link">×</button>
            </div>
          ))}
          {links.length < 6 && <button type="button" className="dashed" style={{ justifyContent: 'center', fontWeight: 600, fontSize: 13, color: 'var(--green)', cursor: 'pointer', padding: 12 }} onClick={() => setLinks((l) => [...l, { label: '', url: '' }])}>+ Add another store link</button>}
          <ErrorNote error={error} />
          {!isNew && <button type="button" className="btn danger" onClick={remove} disabled={!!busy}>Delete item</button>}
        </div>

        <div className="bottom-bar"><button className="btn block" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save to wishlist'}</button></div>
      </form>
    </Screen>
  );
}
