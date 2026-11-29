import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, setSession, type User } from '../api';
import { ErrorNote, Loading, Screen } from '../ui';
import { useT } from '../i18n';

interface Landing { event: { id: string; title: string; type: string; welcome: string; splashPhotos: string[] }; guest: { name: string; message: string } }

const LETTER_MS = 55, START_MS = 500;

/** Personal link /g/:token: the guest's name dances in, their message follows, one tap and they're in. */
export default function GuestLink() {
  const { token } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState<Landing | null>(null);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState(0); // 0 letters, 1 shimmer + message, 2 button
  const [busy, setBusy] = useState(false);
  const t = useT();

  useEffect(() => {
    api<Landing>('GET', `/g/${token}`).then(setData).catch((e) => setError(e.message));
  }, [token]);

  const words = useMemo(() => (data?.guest.name || '').trim().split(/\s+/), [data]);
  const letters = words.join('').length;
  useEffect(() => {
    if (!data) return;
    const a = setTimeout(() => setPhase(1), START_MS + letters * LETTER_MS + 500);
    const b = setTimeout(() => setPhase(2), START_MS + letters * LETTER_MS + 1600);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [data, letters]);

  async function enter() {
    setBusy(true); setError('');
    try {
      const r = await api<{ token: string; user: User; eventId: string }>('POST', `/g/${token}/enter`);
      setSession(r.token, r.user);
      nav(`/e/${r.eventId}/welcome`, { replace: true });
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  if (error && !data) return <Screen className="thanks"><p className="lead" style={{ fontSize: 17, marginTop: 'auto', marginBottom: 'auto' }}>{t('g.invalid')}</p></Screen>;
  if (!data) return <Loading />;
  const [p1, p2] = data.event.splashPhotos;
  let k = 0;

  return (
    <Screen className={`thanks gl ${phase >= 1 ? 'shine' : ''}`}>
      <div className="blob b1" aria-hidden="true" /><div className="blob b2" aria-hidden="true" />
      <div className="gl-stars" aria-hidden="true">{[...Array(7)].map((_, i) => <svg key={i} viewBox="0 0 24 24" style={{ '--n': i } as React.CSSProperties}><path d="M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10Z" /></svg>)}</div>

      <div className="faces rise">
        {p1 ? <img src={p1} alt="" /> : <span className="ph" />}
        {p2 && <img src={p2} alt="" />}
      </div>
      <p className="gl-eyebrow rise d1">{t('g.eyebrow')}</p>

      <h1 className="gl-name" aria-label={data.guest.name}>
        {words.map((w, wi) => (
          <span className="w" key={wi} aria-hidden="true">
            {[...w].map((ch) => <span key={k} style={{ '--i': k++ } as React.CSSProperties}>{ch}</span>)}
          </span>
        ))}
      </h1>

      <p className={`lead gl-msg ${phase >= 1 ? 'in' : ''}`}>{data.guest.message || t('g.defaultMsg')}</p>
      <p className={`gl-by ${phase >= 1 ? 'in' : ''}`}>{t('g.by', { title: data.event.title })}</p>

      <div className={`gl-cta ${phase >= 2 ? 'in' : ''}`}>
        <ErrorNote error={error} />
        <button className="btn light block" disabled={busy || phase < 2} onClick={enter}>{busy ? '…' : t('g.open')}</button>
      </div>
    </Screen>
  );
}
