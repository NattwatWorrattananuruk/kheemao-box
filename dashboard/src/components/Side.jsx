import { SLOT_COUNT, guestState, shortTag } from '../data/model';

const STATE_WORD = { clear: 'Clear', soon: 'Under an hour', over: 'Over limit', unread: 'No blow yet' };

export function Locker({ snap }) {
  const { guests, now, latch } = snap;
  const slots = [...Array(SLOT_COUNT)].map((_, i) => {
    const slot = i + 1;
    const g = guests.find((x) => x.slot === slot && !x.collectedAt);
    return { slot, g, state: g ? guestState(g, now) : 'empty', open: latch?.slot === slot };
  });
  return (
    <section id="locker" aria-labelledby="locker-h">
      <h2 id="locker-h">Locker</h2>
      <ul className="slots">
        {slots.map(({ slot, g, state, open }) => (
          <li key={slot} className={`slot is-${state}${open ? ' is-open' : ''}`}>
            <small className="num">Slot {slot}</small>
            <b className="num">{g ? shortTag(g.tag) : 'Empty'}</b>
            <span className="slot-state">
              {open ? 'Latch open' : g ? STATE_WORD[state] : 'Ready for a key'}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Nodes({ snap }) {
  return (
    <section id="nodes" aria-labelledby="nodes-h">
      <h2 id="nodes-h">Sensor nodes{(snap.source === 'mock' || snap.gatewaySimulated) && <span className="h-meta">sample values</span>}</h2>
      <table className="nodes">
        <thead>
          <tr><th scope="col">Node</th><th scope="col">Latency</th><th scope="col">Delivered</th></tr>
        </thead>
        <tbody>
          {snap.nodes.map((n) => (
            <tr key={n.id} className={n.online ? undefined : 'is-offline'}>
              <th scope="row">
                <span className="node-id num">{n.id}</span>
                {n.sim ? <span className="tag-sim">SIM</span> : snap.source === 'mock' ? <span className="tag-mock">MOCK</span> : null}
                <small>{n.online ? n.label : 'Offline'}</small>
              </th>
              <td className="num">{n.latencyMs == null ? '—' : `${Math.round(n.latencyMs)} ms`}</td>
              <td className="num">{n.deliveredPct == null ? '—' : `${n.deliveredPct.toFixed(1)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function fmtUptime(ms) {
  if (ms == null) return '—';
  const m = Math.floor(ms / 60_000);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`;
}

export function Metrics({ snap }) {
  const m = snap.metrics;
  const rows = [
    ...(m.cloudLatencyMs != null ? [['Cloud → dashboard, measured', `${Math.round(m.cloudLatencyMs)} ms`]] : []),
    ['Node → gateway latency', m.latencyMs == null ? '—' : `${Math.round(m.latencyMs)} ms`],
    ['Packets delivered', m.deliveredPct == null ? '—' : `${m.deliveredPct.toFixed(1)}%`],
    ['Gateway uptime', fmtUptime(m.uptimeMs)],
    ['Room air, MQ-135', m.roomAirV == null ? '—' : `${m.roomAirV.toFixed(2)} V`],
    [snap.source === 'mock' || m.aiAccuracySample ? 'AI accuracy, sample figure' : 'AI accuracy, test set', m.aiAccuracy == null ? '—' : `${Math.round(m.aiAccuracy * 100)}%`],
  ];
  return (
    <section id="metrics" aria-labelledby="metrics-h">
      <h2 id="metrics-h">System metrics{(snap.source === 'mock' || snap.gatewaySimulated) && <span className="h-meta">sample values</span>}</h2>
      <dl className="metrics">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className="num">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
