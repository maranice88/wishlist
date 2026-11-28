import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, getUser, setSession, type User } from '../api';
import { ErrorNote, IconHome, Screen } from '../ui';

/** Handles both /login and invite links /i/:code. After login an invite is joined and the splash shown. */
export default function Login() {
  const { code: inviteCode } = useParams();
  const [search] = useSearchParams();
  const nav = useNavigate();
  const [invite, setInvite] = useState<{ id: string; title: string; welcome: string } | null>(null);
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function afterLogin() {
    if (inviteCode) {
      const { eventId } = await api<{ eventId: string }>('POST', '/join', { inviteCode });
      nav(`/e/${eventId}/welcome`, { replace: true });
    } else {
      nav(search.get('next') || '/', { replace: true });
    }
  }

  useEffect(() => {
    if (inviteCode) {
      api('GET', `/invite/${inviteCode}`).then((r) => setInvite(r.event)).catch((e) => setError(e.message));
    }
    if (getUser()) afterLogin().catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteCode]);

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api('POST', '/auth/start', { email, name });
      setStep('code');
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await api<{ token: string; user: User }>('POST', '/auth/verify', { email, code });
      setSession(r.token, r.user);
      await afterLogin();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  const title = invite?.title || 'Our wishlist';
  return (
    <Screen className="pad">
      <div style={{ paddingTop: 52, display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div style={{ width: 64, height: 64, borderRadius: 18, background: 'var(--green)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <IconHome size={32} />
        </div>
        <p className="muted" style={{ margin: '32px 0 6px', fontSize: 14, fontWeight: 500 }}>{inviteCode ? "You're invited" : 'Welcome back'}</p>
        <h1 style={{ fontSize: 34, lineHeight: 1.1 }}>{title}</h1>
        <p className="muted" style={{ margin: '14px 0 0', fontSize: 15, lineHeight: 1.5 }}>
          {invite?.welcome || 'Pick something from the wishlist — once you pick it, nobody else can.'}
        </p>

        {step === 'email' ? (
          <form onSubmit={sendCode} className="stack" style={{ marginTop: 36 }}>
            <div className="field">
              <label className="lbl" htmlFor="name">Your name</label>
              <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya" autoComplete="name" required maxLength={60} />
            </div>
            <div className="field">
              <label className="lbl" htmlFor="email">Email</label>
              <input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
            </div>
            <ErrorNote error={error} />
            <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send me a login code'}</button>
          </form>
        ) : (
          <form onSubmit={verify} className="stack" style={{ marginTop: 36 }}>
            <div className="field">
              <label className="lbl" htmlFor="code">6-digit code sent to {email}</label>
              <input id="code" className="input" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •" style={{ fontSize: 22, letterSpacing: '0.4em', borderColor: 'var(--green)' }} required autoFocus />
            </div>
            <ErrorNote error={error} />
            <button className="btn" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Open the wishlist'}</button>
            <button type="button" className="btn ghost" onClick={() => { setStep('email'); setCode(''); setError(''); }}>Use a different email</button>
          </form>
        )}
        <p className="tiny" style={{ marginTop: 'auto', paddingTop: 24, textAlign: 'center', lineHeight: 1.5 }}>
          No password needed. Check your spam folder if the code doesn't arrive.
        </p>
      </div>
    </Screen>
  );
}
