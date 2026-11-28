import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getUser, type EventInfo } from '../api';
import { Screen } from '../ui';

const COLORS = ['#F6C453', '#F2A07B', '#FFFFFF', '#A7D7C0', '#F28FAD'];
const bits = Array.from({ length: 22 }, (_, i) => {
  const w = 6 + (i % 3) * 3;
  return { left: `${(i * 23 + 4) % 97}%`, width: w, height: w * 1.6, background: COLORS[i % 5], animationDelay: `${((i * 0.37) % 4.5).toFixed(2)}s`, animationDuration: `${4 + (i % 4) * 0.6}s` };
});

export default function Splash() {
  const { eventId } = useParams();
  const [event, setEvent] = useState<EventInfo | null>(null);
  const user = getUser();
  useEffect(() => { api('GET', `/events/${eventId}`).then((r) => setEvent(r.event)).catch(() => {}); }, [eventId]);

  const photos = event?.splashPhotos || [];
  const slots = photos.length ? photos : ['', '', ''];
  return (
    <Screen className="splash">
      {bits.map((b, i) => <span key={i} className="bit" aria-hidden="true" style={b} />)}
      <div className="house">
        <svg viewBox="0 0 100 110" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {/* sun */}
          <g className="sun">
            <circle cx="86" cy="16" r="7" fill="#F6C453" />
            <g stroke="#F6C453" strokeWidth="1.6">
              {Array.from({ length: 8 }, (_, i) => <line key={i} x1="86" y1="16" x2={86 + 11 * Math.cos((i * Math.PI) / 4)} y2={16 + 11 * Math.sin((i * Math.PI) / 4)} />)}
            </g>
          </g>
          {/* bird */}
          <path className="bird" d="M-6 24c2-2 4-2 5 0 1-2 3-2 5 0" stroke="#fff" strokeWidth="1.2" />
          {/* smoke */}
          <circle className="smoke" cx="68" cy="24" r="2.4" fill="#fff" />
          <circle className="smoke" cx="68" cy="24" r="2.4" fill="#fff" style={{ animationDelay: '.9s' }} />
          <circle className="smoke" cx="68" cy="24" r="2.4" fill="#fff" style={{ animationDelay: '1.8s' }} />
          {/* house */}
          <rect x="64" y="22" width="8" height="16" rx="1" fill="#fff" fillOpacity=".35" />
          <path className="roof" d="M8 52L50 14l42 38" stroke="#fff" strokeOpacity=".5" strokeWidth="2.4" />
          <path d="M18 46v52h64V46" stroke="#fff" strokeOpacity=".35" strokeWidth="2" />
          <circle className="win" cx="50" cy="34" r="5" />
          <rect className="door" x="43" y="76" width="14" height="22" rx="1.5" fill="#F2A07B" />
          <circle cx="54" cy="88" r="1" fill="#fff" />
          {/* cat by the door */}
          <g className="cat">
            <path className="tail" d="M30 94c-5 0-7-4-4-7" stroke="#F6C453" strokeWidth="2" />
            <ellipse cx="34" cy="94" rx="5" ry="4" fill="#F6C453" />
            <circle cx="37" cy="88" r="3.4" fill="#F6C453" />
            <path d="M34.5 86l.5-3 2 2M39.5 86l-.5-3-2 2" fill="#F6C453" stroke="#F6C453" strokeWidth="1" />
            <circle cx="36" cy="88" r=".6" fill="#1F4D38" /><circle cx="38.4" cy="88" r=".6" fill="#1F4D38" />
          </g>
          {/* gift on the doorstep */}
          <g className="gift">
            <rect x="61" y="86" width="14" height="12" rx="1.5" fill="#F28FAD" />
            <rect x="60" y="84" width="16" height="4" rx="1" fill="#F28FAD" />
            <path d="M68 84v14M60 90h16" stroke="#fff" strokeWidth="1.6" />
            <path d="M68 84c-4-6-8-2-3 0M68 84c4-6 8-2 3 0" stroke="#fff" strokeWidth="1.4" />
          </g>
        </svg>
        <div className="faces">
          {slots.map((src, i) => {
            const big = slots.length === 3 ? i === 1 : false;
            return (
              <div key={i} className="float" style={{ animationDelay: `${0.25 * i}s` }}>
                {src
                  ? <img className={`face ${big ? 'big' : ''}`} style={{ animationDelay: `${0.5 + i * 0.3}s, ${2.4 + i * 0.4}s` }} src={src} alt="" />
                  : <div className={`face placeholder ${big ? 'big' : ''}`} style={{ animationDelay: `${0.5 + i * 0.3}s, ${2.4 + i * 0.4}s` }}>Photo {i + 1}</div>}
              </div>
            );
          })}
        </div>
      </div>
      <h1 className="rise" style={{ animationDelay: '1.5s', marginTop: 20, fontSize: 'clamp(34px, 9vw, 44px)', lineHeight: 1.05, textAlign: 'center' }}>
        Welcome{user ? `, ${user.name}` : ''}! <span className="wave" aria-hidden="true">👋</span>
      </h1>
      <p className="rise" style={{ animationDelay: '1.75s', margin: '14px 0 0', fontSize: 17, lineHeight: 1.5, textAlign: 'center', color: '#E3EFE8' }}>
        {event?.welcome || 'Thanks for helping us turn our new place into a home.'}
      </p>
      <Link to={`/e/${eventId}`} className="btn block rise" style={{ animationDelay: '2.1s', marginTop: 'auto' }}>See the wishlist</Link>
      <Link to={`/e/${eventId}`} style={{ marginTop: 10, padding: 12, fontSize: 14, color: '#E3EFE8', textDecoration: 'none' }}>Skip</Link>
    </Screen>
  );
}
