import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getUser, type EventInfo } from '../api';
import { Screen } from '../ui';

const COLORS = ['#F6C453', '#F2A07B', '#FFFFFF', '#A7D7C0', '#F28FAD'];
const bits = Array.from({ length: 16 }, (_, i) => {
  const w = 6 + (i % 3) * 3;
  return { left: `${(i * 23 + 4) % 97}%`, width: w, height: w * 1.6, background: COLORS[i % 5], animationDelay: `${((i * 0.37) % 4.5).toFixed(2)}s` };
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
        <svg width="300" height="300" viewBox="0 0 100 100" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path className="roof" d="M8 52L50 14l42 38" /><path d="M18 46v46h64V46" />
        </svg>
        <div className="faces">
          {slots.map((src, i) => {
            const big = slots.length === 3 ? i === 1 : false;
            return (
              <div key={i} className="float" style={{ animationDelay: `${0.25 * i}s` }}>
                {src
                  ? <img className={`face ${big ? 'big' : ''}`} style={{ animationDelay: `${0.5 + i * 0.3}s` }} src={src} alt="" />
                  : <div className={`face placeholder ${big ? 'big' : ''}`} style={{ animationDelay: `${0.5 + i * 0.3}s` }}>Photo {i + 1}</div>}
              </div>
            );
          })}
        </div>
      </div>
      <h1 className="rise" style={{ animationDelay: '1.5s', marginTop: 28, fontSize: 34, lineHeight: 1.1, textAlign: 'center' }}>
        Welcome{user ? `, ${user.name}` : ''}!
      </h1>
      <p className="rise" style={{ animationDelay: '1.75s', margin: '12px 0 0', fontSize: 16, lineHeight: 1.5, textAlign: 'center', color: '#E3EFE8' }}>
        {event?.welcome || 'Thanks for helping us turn our new place into a home.'}
      </p>
      <Link to={`/e/${eventId}`} className="btn block rise" style={{ animationDelay: '2.1s', marginTop: 'auto' }}>See the wishlist</Link>
      <Link to={`/e/${eventId}`} style={{ marginTop: 10, padding: 12, fontSize: 14, color: '#E3EFE8', textDecoration: 'none' }}>Skip</Link>
    </Screen>
  );
}
