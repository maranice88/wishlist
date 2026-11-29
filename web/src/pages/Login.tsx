import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, getUser, setSession, type User } from '../api';
import { ErrorNote, IconHome, LangSwitch } from '../ui';
import { useT } from '../i18n';

interface Invite { id: string; title: string; welcome: string; splashPhotos?: string[] }

/** Handles both /login and invite links /i/:code. After login an invite is joined and the splash shown. */
export default function Login() {
  const { code: inviteCode } = useParams();
  const [search] = useSearchParams();
  const nav = useNavigate();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const t = useT();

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

  const title = invite?.title || t('login.defaultTitle');
  const photo = invite?.splashPhotos?.[0];
  return (
    <>
      <div className="login-bg" aria-hidden="true">{photo && <img src={photo} alt="" />}<div className="scrim" /></div>
      <div className="login" style={{ maxWidth: 560, margin: '0 auto' }}>
        <div className="row between">
          <span className="brand"><IconHome size={22} />{t('login.brand')}</span>
          <LangSwitch className="glass" />
        </div>

        <div className="stack" style={{ marginTop: 'auto', gap: 18 }}>
          <div className="stack" style={{ gap: 8 }}>
            <span className="pill glass" style={{ color: '#fff', width: 'fit-content', padding: '6px 10px', fontSize: 12, letterSpacing: '.04em', textTransform: 'uppercase' }}>{inviteCode ? t('login.pill') : t('login.welcomeBack')}</span>
            <h1>{title}</h1>
            <p className="lead">{invite?.welcome || t('login.intro')}</p>
          </div>

          {step === 'email' ? (
            <form onSubmit={sendCode}>
              <div className="field">
                <label className="lbl" htmlFor="name">{t('login.name')}</label>
                <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('login.namePh')} autoComplete="name" required maxLength={60} />
              </div>
              <div className="field">
                <label className="lbl" htmlFor="email">{t('login.email')}</label>
                <input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
              </div>
              <ErrorNote error={error} />
              <button className="btn" disabled={busy}>{busy ? t('login.sending') : t('login.send')}</button>
              <span className="tiny" style={{ textAlign: 'center' }}>{inviteCode ? t('login.private') : t('login.footer')}</span>
            </form>
          ) : (
            <form onSubmit={verify}>
              <div className="field">
                <label className="lbl" htmlFor="code">{t('login.codeLabel', { email })}</label>
                <input id="code" className="input" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="• • • • • •" style={{ fontSize: 22, letterSpacing: '0.4em', borderColor: 'var(--green)', height: 56 }} required autoFocus />
              </div>
              <ErrorNote error={error} />
              <button className="btn" disabled={busy || code.length !== 6}>{busy ? t('login.checking') : t('login.open')}</button>
              <button type="button" className="btn ghost" onClick={() => { setStep('email'); setCode(''); setError(''); }}>{t('login.otherEmail')}</button>
              <span className="tiny" style={{ textAlign: 'center' }}>{t('login.footer')}</span>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
