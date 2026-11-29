import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, getUser, logout } from '../api';
import { ErrorNote, LangSwitch, Loading, Screen } from '../ui';
import { useT } from '../i18n';

interface Ev { id: string; title: string; role: 'owner' | 'guest' }
const TYPES = ['housewarming', 'birthday', 'wedding', 'baby', 'other'];

/** Lists the user's events. Guests with a single list go straight to it. Admins can create lists. */
export default function Home() {
  const user = getUser();
  const nav = useNavigate();
  const onAdminPath = useLocation().pathname === '/admin';
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState('housewarming');
  const [busy, setBusy] = useState(false);
  const t = useT();

  useEffect(() => { if (user) api<{ events: Ev[] }>('GET', '/events').then((r) => setEvents(r.events)).catch((e) => setError(e.message)); }, []);
  if (!user) return <Navigate to="/login" replace />;
  if (!events) return error ? <Screen className="pad"><ErrorNote error={error} /></Screen> : <Loading />;
  // /admin is the owners' entry point: it always shows the list overview, never jumps into a list
  if (!user.isAdmin && events.length === 1 && !onAdminPath) return <Navigate to={`/e/${events[0].id}`} replace />;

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
          <p className="small muted" style={{ margin: 0 }}>{t('hi', { name: user.name })}</p>
          <h1 style={{ fontSize: 28 }}>{t('home.yourLists')}</h1>
        </div>
        <div className="row" style={{ gap: 8 }}><LangSwitch /><button className="btn ghost sm" onClick={() => { logout(); nav('/login'); }}>{t('logout')}</button></div>
      </div>
      <div className="stack" style={{ marginTop: 20 }}>
        {events.length === 0 && <p className="muted">{user.isAdmin ? t('home.noListsAdmin') : t('home.noListsGuest')}</p>}
        {events.map((e) => (
          <div key={e.id} className="card row between">
            <Link to={`/e/${e.id}`} style={{ fontWeight: 600, color: 'var(--ink)', textDecoration: 'none', fontSize: 16 }}>{e.title}</Link>
            {e.role === 'owner' && <Link to={`/admin/e/${e.id}`} className="btn secondary sm">{t('home.manage')}</Link>}
          </div>
        ))}
        {user.isAdmin && !creating && <button className="dashed" style={{ justifyContent: 'center', fontWeight: 600, color: 'var(--green)', cursor: 'pointer' }} onClick={() => setCreating(true)}>{t('home.newList')}</button>}
        {creating && (
          <form className="card stack" onSubmit={create}>
            <div className="field">
              <label className="lbl" htmlFor="t">{t('home.listName')}</label>
              <input id="t" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('home.listNamePh')} required maxLength={80} autoFocus />
            </div>
            <div className="chips wrap">
              {TYPES.map((v) => <button type="button" key={v} className={`chip ${type === v ? 'on' : ''}`} onClick={() => setType(v)}>{t(`type.${v}`)}</button>)}
            </div>
            <ErrorNote error={error} />
            <button className="btn" disabled={busy}>{t('home.create')}</button>
          </form>
        )}
      </div>
    </Screen>
  );
}
