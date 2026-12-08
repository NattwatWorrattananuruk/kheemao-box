import { useEffect, useState } from 'react';
import { LIMIT_BAC, SCENARIOS } from '../data/model';

const SPARKS = [
  { key: 'mq3', label: 'MQ-3', min: 0, max: 1, color: 'var(--over)', limit: LIMIT_BAC },
  { key: 'air', label: 'MQ-135', min: 0, max: 5, color: 'var(--ink)' },
  { key: 'mic', label: 'Mic', min: 0, max: 100, color: 'var(--mute)' },
  { key: 'rh', label: 'Humidity', min: 30, max: 100, color: 'var(--brown)' },
];
const DECISION = { release: 'Released', hold: 'Held', retry: 'Blow again' };
const W = 200;
const H = 26;

function Spark({ spec, samples }) {
  const pts = samples.map((s, i) => [i, s[spec.key]]).filter(([, v]) => v != null);
  if (!pts.length) return null;
  const n = Math.max(samples.length - 1, 1);
  const y = (v) => H - 2 - ((Math.min(Math.max(v, spec.min), spec.max) - spec.min) / (spec.max - spec.min)) * (H - 4);
  const first = samples.findIndex((s) => s.inBlow);
  const last = samples.findLastIndex((s) => s.inBlow);
  return (
    <div className="spark">
      <span>{spec.label}</span>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {first >= 0 && <rect x={(first / n) * W} y="0" width={Math.max(((last - first) / n) * W, 2)} height={H} className="trace-window" />}
        {spec.limit != null && <line x1="0" x2={W} y1={y(spec.limit)} y2={y(spec.limit)} className="trace-limit" />}
        <polyline points={pts.map(([i, v]) => `${((i / n) * W).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} fill="none" stroke={spec.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function facts(b) {
  const peak = (k) => Math.max(...b.samples.map((s) => s[k] ?? -Infinity));
  const mq3 = peak('mq3');
  const air = peak('air');
  const airS = b.samples.filter((s) => s.inBlow).length / 10;
  return [
    ['Result', DECISION[b.decision] ?? b.decision],
    ['AI: real breath', b.pValid == null ? '—' : `${Math.round(b.pValid * 100)}%`],
    ['MQ-3 peak', Number.isFinite(mq3) ? `${mq3.toFixed(2)} ‰` : '—'],
    ['MQ-135 peak', Number.isFinite(air) ? `${air.toFixed(2)} V` : '—'],
    ['Airflow', `${airS.toFixed(1)} s of ${(b.samples.length / 10).toFixed(0)} s`],
  ];
}

function Card({ sc, blow }) {
  return (
    <li className={`scenario is-${sc.tone}`}>
      <h3>{sc.title}</h3>
      <p>{sc.text}</p>
      {sc.id == null ? (
        <p className="scenario-none">Not recorded yet: no blow has ended over the limit.</p>
      ) : blow === undefined ? (
        <p className="scenario-none">Loading the log…</p>
      ) : blow === null ? (
        <p className="scenario-none">Log {sc.id} not found.</p>
      ) : (
        <>
          <div className="sparks">{SPARKS.map((s) => <Spark key={s.key} spec={s} samples={blow.samples} />)}</div>
          <dl className="scenario-facts">
            {facts(blow).map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>
            ))}
          </dl>
          <small className="num">
            {new Date(blow.endedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}, blows/{blow.id}
          </small>
        </>
      )}
    </li>
  );
}

export function Scenarios({ loadBlows }) {
  const [blows, setBlows] = useState({});
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!loadBlows) return;
    const ids = SCENARIOS.filter((s) => s.id).map((s) => s.id);
    loadBlows(ids)
      .then((list) => setBlows(Object.fromEntries(ids.map((id, i) => [id, list[i]]))))
      .catch(setError);
  }, [loadBlows]);
  if (!loadBlows) return null; // simulator: these are real logs only
  return (
    <section className="scenarios" id="scenarios" aria-labelledby="scenarios-h">
      <h2 id="scenarios-h">
        Scenarios
        <span className="h-meta">real blows from the log, one per outcome, 6 s each</span>
      </h2>
      {error ? (
        <p className="empty">Could not load the logs: {String(error.message ?? error)}</p>
      ) : (
        <ul className="scenario-list">
          {SCENARIOS.map((sc) => <Card key={sc.key} sc={sc} blow={sc.id ? blows[sc.id] : null} />)}
        </ul>
      )}
    </section>
  );
}
