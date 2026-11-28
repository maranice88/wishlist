import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, getUser, logout } from '../api';
import { ErrorNote, Loading, Screen } from '../ui';

interface Ev { id: string; title: string; role: 'owner' | 'guest' }
const TYPES = [['housewarming', 'New home'], ['birthday', 'Birthday'], ['wedding', 'Wedding'], ['baby', 'Baby'], ['other', 'Other']];

/** Lists the user's events. Guests with a single list go straight to it. Admins can create lists. */
export default function Home() {
  const user = getUser();
  const nav = useNavigate();
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState('housewarming');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (user) api<{ events: Ev[] }>('GET', '/events').then((r) => setEvents(r.events)).catch((e) => setError(e.message)); }, []);
  if (!user) return <Navigate to="/login" replace />;
  if (!events) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  if (!user.isAdmin && events.length === 1) return <Navigate to={`/e/${events[0].id}`} replace />;

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await api('POST', '/events', { title, type });
      nav(`/admin/e/${r.event.id}`);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <Screen className="pad">
      <div className="row between" style={{ paddingTop: 32 }}>
        <div>
          <p className="small muted" style={{ margin: 0 }}>Hi {user.name}</p>
          <h1 style={{ fontSize: 28 }}>Your lists</h1>
        </div>
        <button className="btn ghost sm" onClick={() => { logout(); nav('/login'); }}>Log out</button>
      </div>
      <div className="stack" style={{ marginTop: 20 }}>
        {events.length === 0 && <p className="muted">{user.isAdmin ? 'No lists yet — create your first one.' : 'Open the invite link you received to see a wishlist.'}</p>}
        {events.map((e) => (
          <div key={e.id} className="card row between">
            <Link to={`/e/${e.id}`} style={{ fontWeight: 600, color: 'var(--ink)', textDecoration: 'none', fontSize: 16 }}>{e.title}</Link>
            {e.role === 'owner' && <Link to={`/admin/e/${e.id}`} className="btn secondary sm">Manage</Link>}
          </div>
        ))}
        {user.isAdmin && !creating && <button className="dashed" style={{ justifyContent: 'center', fontWeight: 600, color: 'var(--green)', cursor: 'pointer' }} onClick={() => setCreating(true)}>+ New list</button>}
        {creating && (
          <form className="card stack" onSubmit={create}>
            <div className="field">
              <label className="lbl" htmlFor="t">Name of the list</label>
              <input id="t" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Our new home" required maxLength={80} autoFocus />
            </div>
            <div className="chips wrap">
              {TYPES.map(([v, l]) => <button type="button" key={v} className={`chip ${type === v ? 'on' : ''}`} onClick={() => setType(v)}>{l}</button>)}
            </div>
            <ErrorNote error={error} />
            <button className="btn" disabled={busy}>Create list</button>
          </form>
        )}
      </div>
    </Screen>
  );
}
