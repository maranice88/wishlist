import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getUser, type EventData } from '../api';
import { IconGift } from '../ui';

// Welcome screen in the style of an iOS onboarding sheet: the first host photo sharpens out of a blur,
// the second glides out from behind it, then the copy, three "how it works" rows and the button rise in.
const IconLock = () => <svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
const IconCard = () => <svg viewBox="0 0 24 24"><path d="M3 7h18v10H3z" /><path d="M3 11h18M7 15h3" /></svg>;
const Silhouette = () => <svg viewBox="0 0 100 100" className="sil"><circle cx="50" cy="38" r="18" /><path d="M16 92c2-22 16-32 34-32s32 10 34 32z" /></svg>;

export default function Splash() {
  const { eventId } = useParams();
  const [data, setData] = useState<EventData | null>(null);
  const user = getUser();
  useEffect(() => { api<EventData>('GET', `/events/${eventId}`).then(setData).catch(() => {}); }, [eventId]);

  const event = data?.event;
  const photos = event?.splashPhotos || [];
  const [p1, p2] = photos;
  const hasVouchers = !data || data.stores.length > 0;
  const first = user?.name?.trim().split(/\s+/)[0];

  return (
    <div className="screen onboard">
      <div className="ob-bar"><Link to={`/e/${eventId}`} className="ob-skip">Skip</Link></div>

      <div className={`ob-hero ${p2 ? 'two' : 'one'}`} aria-label="Photos of the hosts">
        <div className="ob-avatar a1">{p1 ? <img src={p1} alt="" /> : <Silhouette />}</div>
        {p2 && <div className="ob-avatar a2"><img src={p2} alt="" /></div>}
        <div className="ob-veil" aria-hidden="true"><Silhouette /></div>
        {p2 && <div className="ob-badge" aria-hidden="true">🎉</div>}
      </div>

      <div className="ob-eyebrow">Surprise{first ? `, ${first}` : ''}</div>
      <h1 className="ob-title">{event?.title || 'Our new home'}</h1>
      <p className="ob-sub">{event?.welcome || 'You’re invited to help turn it into a home. Pick something from the list, or send a voucher.'}</p>

      <div className="ob-rows">
        <div className="ob-row"><div className="ob-ico"><IconGift size={20} /></div><div><b>Pick a gift</b><span>Choose anything from the list. It’s reserved for you right away.</span></div></div>
        <div className="ob-row"><div className="ob-ico"><IconLock /></div><div><b>No double gifts</b><span>Once picked, an item is locked so nobody else buys the same.</span></div></div>
        {hasVouchers && <div className="ob-row"><div className="ob-ico"><IconCard /></div><div><b>Or send a voucher</b><span>Prefer a gift card? Pick a store and let them know.</span></div></div>}
      </div>

      <div className="ob-foot">
        <Link to={`/e/${eventId}`} className="btn block ob-cta">Continue</Link>
      </div>
    </div>
  );
}
