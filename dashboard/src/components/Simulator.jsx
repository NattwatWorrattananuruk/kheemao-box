import { useEffect, useState } from 'react';
import { LogIn, Wind } from 'lucide-react';
import { CLASSES, shortTag } from '../data/model';

// Demo controls. Only rendered when the data comes from the built-in simulator.
export function SimulatorBar({ snap, actions }) {
  const held = snap.guests.filter((g) => !g.collectedAt);
  const [tag, setTag] = useState('');
  const [cls, setCls] = useState('breath_alcohol');
  const [msg, setMsg] = useState(null);
  const busy = snap.blow.phase !== 'idle';

  useEffect(() => {
    if (!held.some((g) => g.tag === tag)) setTag(held[0]?.tag ?? '');
  }, [held, tag]);

  const run = (result) => setMsg(result?.error ?? null);

  return (
    <form className="simbar" aria-label="Simulator controls" onSubmit={(e) => { e.preventDefault(); run(actions.blow(tag, cls)); }}>
      <span className="simbar-name">Simulator</span>
      <button type="button" className="btn" onClick={() => run(actions.checkIn())}>
        <LogIn size={16} strokeWidth={2} aria-hidden="true" /> Check in a key
      </button>
      <label>
        <span>Guest</span>
        <select value={tag} onChange={(e) => setTag(e.target.value)} disabled={!held.length}>
          {held.map((g) => <option key={g.tag} value={g.tag}>Tag {shortTag(g.tag)} · slot {g.slot}</option>)}
        </select>
      </label>
      <label>
        <span>Blow type</span>
        <select value={cls} onChange={(e) => setCls(e.target.value)}>
          {CLASSES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy || !tag}>
        <Wind size={16} strokeWidth={2} aria-hidden="true" /> {busy ? 'Reading blow' : 'Run test blow'}
      </button>
      <div className="seg" role="group" aria-label="Clock speed">
        {[1, 60].map((s) => (
          <button key={s} type="button" aria-pressed={snap.speed === s} onClick={() => actions.setSpeed(s)}>
            ×{s}
          </button>
        ))}
      </div>
      {msg && <p className="simbar-msg" role="alert">{msg}</p>}
    </form>
  );
}
