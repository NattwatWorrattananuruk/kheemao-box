import { LIMIT_BAC, classById, fmtDuration, minutesToClear, shortTag } from '../data/model';

const TRACES = [
  { key: 'mq3', label: 'MQ-3 alcohol', min: 0, max: 1, unit: '‰', digits: 2, color: 'var(--over)', limit: LIMIT_BAC },
  { key: 'rh', label: 'Humidity', min: 30, max: 100, unit: '%', digits: 0, color: 'var(--brown)' },
  { key: 'mic', label: 'Mic level', min: 0, max: 100, unit: '', digits: 0, color: 'var(--mute)' },
  { key: 'air', label: 'MQ-135 room air', min: 0, max: 5, unit: ' V', digits: 2, color: 'var(--mute)' },
];
const W = 400;
const H = 40;

function Trace({ spec, trace }) {
  const n = Math.max(trace.length - 1, 1);
  const y = (v) => H - 2 - ((Math.min(Math.max(v, spec.min), spec.max) - spec.min) / (spec.max - spec.min)) * (H - 4);
  const points = trace.map((s, i) => `${((i / n) * W).toFixed(1)},${y(s[spec.key]).toFixed(1)}`).join(' ');
  // Shade the stretch of samples taken while air was moving.
  const first = trace.findIndex((s) => s.inBlow);
  const last = trace.findLastIndex((s) => s.inBlow);
  const now = trace[trace.length - 1]?.[spec.key];
  return (
    <div className="trace">
      <span className="trace-label">{spec.label}</span>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {first >= 0 && (
          <rect x={(first / n) * W} y="0" width={((last - first) / n) * W} height={H} className="trace-window" />
        )}
        {spec.limit != null && (
          <line x1="0" x2={W} y1={y(spec.limit)} y2={y(spec.limit)} className="trace-limit" />
        )}
        <polyline points={points} fill="none" stroke={spec.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <em className="num">
        {now == null ? '—' : now.toFixed(spec.digits)}
        <small>{spec.unit}</small>
      </em>
    </div>
  );
}

function Verdict({ blow, lastBlow, latch }) {
  if (blow.phase === 'sampling') {
    return (
      <div className="verdict" aria-live="polite">
        <h3 className="verdict-word is-reading">Reading</h3>
        <p>Keep blowing steadily for about four seconds.</p>
      </div>
    );
  }
  if (!lastBlow) {
    return (
      <div className="verdict" aria-live="polite">
        <h3 className="verdict-word is-idle">No blow yet</h3>
        <p>A guest taps their wristband, then blows into the breath port.</p>
      </div>
    );
  }
  const cls = classById[lastBlow.verdict] ?? { id: lastBlow.verdict, label: lastBlow.verdict ?? 'Unknown' };
  const ranked = Object.entries(lastBlow.probs).sort((a, b) => b[1] - a[1]).slice(0, 3);
  let word, tone, line;
  if (lastBlow.decision === 'release') {
    word = 'Clear';
    tone = 'clear';
    line = latch?.slot === lastBlow.slot
      ? `${cls.label}, ${lastBlow.bac.toFixed(2)}‰. Slot ${lastBlow.slot} latch is open.`
      : `${cls.label}, ${lastBlow.bac.toFixed(2)}‰. Key released from slot ${lastBlow.slot}.`;
  } else if (lastBlow.decision === 'hold') {
    word = 'Over limit';
    tone = 'over';
    line = `${cls.label}, ${lastBlow.bac.toFixed(2)}‰. Key stays in slot ${lastBlow.slot}, clear in about ${fmtDuration(minutesToClear(lastBlow.bac))}.`;
  } else {
    word = 'Blow again';
    tone = 'wait';
    line = cls.id === 'unclassified'
      ? 'No real blow detected: not enough airflow or humidity. Nothing was measured; the key stays locked.'
      : `Looks like ${cls.label.toLowerCase()}, not a breath. Nothing was measured; the key stays locked.`;
  }
  return (
    <div className="verdict" aria-live="polite">
      <h3 key={lastBlow.endedAt} className={`verdict-word is-${tone}`}>{word}</h3>
      <p>{line}</p>
      <table className="conf">
        <caption>AI classifier confidence</caption>
        <tbody>
          {ranked.map(([id, p]) => (
            <tr key={id} className={id === lastBlow.verdict ? 'is-top' : undefined}>
              <th scope="row">{classById[id]?.label ?? id}</th>
              <td className="num">{p.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BlowPanel({ snap }) {
  const { blow, lastBlow, trace, latch } = snap;
  const who = blow.phase !== 'idle' ? blow : lastBlow;
  return (
    <section className="blow panel" id="blow" aria-labelledby="blow-h">
      <div>
        <h2 id="blow-h">
          {blow.phase === 'sampling' ? 'Blow in progress' : 'Breath port'}
          <span className="h-meta">
            {who ? `Tag ${shortTag(who.tag)}, slot ${who.slot}, node-01` : 'node-01, live'}
          </span>
        </h2>
        <div className="traces">
          {TRACES.filter((t) => trace.some((s) => s[t.key] != null)).map((t) => <Trace key={t.key} spec={t} trace={trace} />)}
        </div>
        <p className="trace-note">Last 9 s from node-01. Shaded: air moving. Dashed: {LIMIT_BAC.toFixed(2)}‰ release limit.</p>
      </div>
      <Verdict blow={blow} lastBlow={lastBlow} latch={latch} />
    </section>
  );
}
