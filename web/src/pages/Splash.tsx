import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getUser, type EventData } from '../api';
import { IconGift } from '../ui';
import { useT } from '../i18n';

// Welcome page after joining: the hosts' photo fills the top half and sharpens out of a blur, the second
// photo pops in as a round badge, then the title, text and three "how it works" rows rise in. Continue sticks to the bottom.
const IconLock = () => <svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
const IconCard = () => <svg viewBox="0 0 24 24"><path d="M3 7h18v10H3z" /><path d="M3 11h18M7 15h3" /></svg>;

export default function Splash() {
  const { eventId } = useParams();
  const [data, setData] = useState<EventData | null>(null);
  const user = getUser();
  const t = useT();
  useEffect(() => { api<EventData>('GET', `/events/${eventId}`).then(setData).catch(() => {}); }, [eventId]);

  const event = data?.event;
  const [p1, p2] = event?.splashPhotos || [];
  const hasVouchers = !data || data.stores.length > 0;
  const first = user?.name?.trim().split(/\s+/)[0];

  return (
    <div className="screen wel">
      <div className="wel-hero">
        <div className="wel-clip">
          {p1 && <img className="wel-photo" src={p1} alt="" />}
          <div className="wel-fade" aria-hidden="true" />
        </div>
        <Link to={`/e/${eventId}`} className="pill glass wel-skip">{t('splash.skip')}</Link>
        {p2 && <img className="wel-badge" src={p2} alt="" />}
      </div>

      <div className="wel-body">
        <span className="wel-eyebrow">{first ? t('splash.surpriseName', { name: first }) : t('splash.surprise')}</span>
        <h1 className="wel-title">{event?.title || t('splash.defaultTitle')}</h1>
        <p className="wel-sub">{event?.welcome || t('splash.defaultSub')}</p>
        <div className="wel-rows">
          <div className="wel-row"><div className="ob-ico"><IconGift size={20} /></div><div><b>{t('splash.r1')}</b><span>{t('splash.r1s')}</span></div></div>
          <div className="wel-row"><div className="ob-ico"><IconLock /></div><div><b>{t('splash.r2')}</b><span>{t('splash.r2s')}</span></div></div>
          {hasVouchers && <div className="wel-row"><div className="ob-ico"><IconCard /></div><div><b>{t('splash.r3')}</b><span>{t('splash.r3s')}</span></div></div>}
        </div>
      </div>

      <div className="bottom-bar wel-foot">
        <Link to={`/e/${eventId}`} className="btn block">{t('splash.continue')}</Link>
      </div>
    </div>
  );
}
