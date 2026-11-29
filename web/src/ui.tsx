import type { ReactNode, SVGProps } from 'react';
import { Link } from 'react-router-dom';
import { setLang, t, useLang } from './i18n';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 22): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
});
export const IconHome = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></svg>;
export const IconGift = ({ size, ...p }: P) => <svg {...base(size)} {...p}><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1s6 1 6 1zM12 8c2-4 6-4 6-1s-6 1-6 1z" /></svg>;
export const IconCheck = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M20 6L9 17l-5-5" /></svg>;
export const IconBack = ({ size, ...p }: P) => <svg {...base(size)} strokeWidth={2} {...p}><path d="M15 18l-6-6 6-6" /></svg>;
export const IconPhoto = ({ size, ...p }: P) => <svg {...base(size)} {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 17l-5-5-9 8" /></svg>;
export const IconLogout = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></svg>;
export const IconSettings = ({ size, ...p }: P) => <svg {...base(size)} {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>;

export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`screen ${className}`}>{children}</div>;
}

export function BackButton({ to, label }: { to: string; label?: string }) {
  return <Link to={to} className="round-btn" aria-label={label || t('back')}><IconBack size={20} /></Link>;
}

/** EN | DE toggle. */
export function LangSwitch({ className = '' }: { className?: string }) {
  const lang = useLang();
  return (
    <div className={`lang ${className}`} role="group" aria-label="Language">
      {(['de', 'en'] as const).map((l) => <button key={l} type="button" className={lang === l ? 'on' : ''} aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}
    </div>
  );
}

const tints = ['#E9E1D3', '#DCE6E0', '#DDE3EC', '#D9E7D6', '#EFE3DA', '#E8E2D6'];
export function Thumb({ src, seed, size, className = '' }: { src: string; seed: string; size?: number; className?: string }) {
  const tint = tints[[...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % tints.length];
  const style = size ? { width: size, height: size } : undefined;
  if (src) return <img className={`thumb ${className}`} style={style} src={src} alt="" loading="lazy" />;
  return <div className={`thumb ${className}`} style={{ ...style, background: tint }}><IconPhoto size={28} style={{ opacity: 0.45 }} /></div>;
}

export function ErrorNote({ error }: { error: string }) {
  if (!error) return null;
  return <p className="error" role="alert">{error}</p>;
}

/** Bottom sheet for a short, friendly interruption (e.g. "that's over your budget"). */
export function Sheet({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: string; children: ReactNode; actions?: ReactNode }) {
  if (!open) return null;
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-ico" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg></div>
        <h2>{title}</h2>
        <div className="modal-body">{children}</div>
        <div className="stack" style={{ gap: 8 }}>{actions}</div>
      </div>
    </div>
  );
}

export function Loading() {
  useLang();
  return <div className="loading" role="status">{t('loading')}</div>;
}
