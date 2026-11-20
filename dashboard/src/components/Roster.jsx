import { SCALE_MIN, bacAt, fmtClock, fmtDuration, guestState, minutesToClear, shortTag } from '../data/model';

const TICKS = [0, 30, 60, 90, 120];

function Band({ guest, now, latch }) {
  const state = guestState(guest, now);
  const bac = bacAt(guest, now);
  const min = minutesToClear(bac);
  const open = latch?.slot === guest.slot && state !== 'collected';
  const pct = min == null ? 0 : Math.min(min, SCALE_MIN) / SCALE_MIN;

  let label;
  if (state === 'collected') label = `Collected ${fmtClock(guest.collectedAt)}`;
  else if (open) label = `Latch open${latch.secondsLeft != null ? `, closes in ${Math.ceil(latch.secondsLeft)} s` : ''}`;
  else if (state === 'unread') label = 'No blow yet';
  else if (state === 'clear') label = 'Clear, can blow to release';
  else label = `Clear in ${min > SCALE_MIN ? `${fmtDuration(min)} (off scale)` : fmtDuration(min)}`;

  // Text sits inside the band when the band is long enough to hold it.
  const inside = pct > 0.42;

  return (
    <li className={`band is-${state}${open ? ' is-open' : ''}`}>
      <div className="band-id">
        <b>Tag {shortTag(guest.tag)}</b>
        <small className="num">
          slot {guest.slot}
          {state !== 'collected' && bac != null ? ` · ${bac.toFixed(2)}‰ now` : ''}
        </small>
      </div>
      <div className="strip" role="img" aria-label={`Tag ${guest.tag}, slot ${guest.slot}: ${label}`}>
        <div className="run" style={{ width: `${pct * 100}%` }}>
          {inside && <span>{label}</span>}
        </div>
        {!inside && <span className="strip-label">{label}</span>}
        <span className="tab num">S{guest.slot}</span>
      </div>
    </li>
  );
}

// Held keys by minutes left, then unread, then the most recent collections.
function rank(g, now) {
  if (g.collectedAt) return 1e12 - g.collectedAt / 1e3;
  return minutesToClear(bacAt(g, now)) ?? 1e6;
}

export function Roster({ snap }) {
  const { guests, now, latch } = snap;
  const sorted = guests.slice().sort((a, b) => rank(a, now) - rank(b, now)).slice(0, 8);
  const held = guests.filter((g) => !g.collectedAt).length;

  return (
    <section className="roster" id="guests" aria-labelledby="guests-h">
      <h2 id="guests-h">
        Guests
        <span className="h-meta">{held} keys held · soonest clear first · band length is time left</span>
      </h2>
      <div className="scale num" aria-hidden="true">
        <span />
        <div>
          {TICKS.map((t) => (
            <span key={t} style={{ left: `${(t / SCALE_MIN) * 100}%` }}>{t === 0 ? 'now' : `+${t}`}</span>
          ))}
        </div>
      </div>
      {sorted.length ? (
        <ol className="bands">
          {sorted.map((g) => <Band key={g.tag} guest={g} now={now} latch={latch} />)}
        </ol>
      ) : (
        <p className="empty">No keys tonight yet. When a guest taps their wristband and drops a key, their band appears here.</p>
      )}
    </section>
  );
}
