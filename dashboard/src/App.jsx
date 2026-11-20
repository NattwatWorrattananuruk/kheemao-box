import { useState } from 'react';
import { Activity, Lock, Users, Wind } from 'lucide-react';
import { useTonight } from './data/useTonight';
import { SLOT_COUNT } from './data/model';
import { BlowPanel } from './components/BlowPanel';
import { Roster } from './components/Roster';
import { Locker, Metrics, Nodes } from './components/Side';
import { SimulatorBar } from './components/Simulator';

const NAV = [
  { href: '#blow', label: 'Breath port', Icon: Wind },
  { href: '#guests', label: 'Guests', Icon: Users },
  { href: '#locker', label: 'Locker', Icon: Lock },
  { href: '#nodes', label: 'Nodes and metrics', Icon: Activity },
];

function Live({ snap }) {
  const age = (snap.realNow - snap.lastPacketAt) / 1000;
  const stale = !snap.lastPacketAt || age > (snap.source === "firebase" ? 12 : 5);
  return (
    <p className={`live num${stale ? ' is-stale' : ''}`} role="status">
      <span className="live-dot" aria-hidden="true" />
      {!snap.lastPacketAt ? 'Waiting for the gateway' : stale ? `No packets for ${Math.round(age)} s` : `Live · last packet ${age.toFixed(1)} s ago`}
    </p>
  );
}

export default function App() {
  const { snap, actions, error } = useTonight();
  const [active, setActive] = useState('#blow');

  return (
    <div className="shell">
      <nav className="rail" aria-label="Sections">
        <span className="rail-mark" aria-label="KheeMao Box">KM</span>
        {NAV.map(({ href, label, Icon }) => (
          <a key={href} href={href} className={active === href ? 'is-on' : undefined} aria-current={active === href ? 'true' : undefined} onClick={() => setActive(href)} title={label}>
            <Icon size={20} strokeWidth={2} aria-hidden="true" />
            <span className="sr-only">{label}</span>
          </a>
        ))}
      </nav>

      {error ? (
        <main className="main"><p className="empty">Could not connect to the data source: {String(error.message ?? error)}. Check the Firebase settings in .env.local.</p></main>
      ) : !snap ? (
        <main className="main"><p className="empty">Connecting to the gateway…</p></main>
      ) : (
        <>
          <main className="main">
            <header className="top">
              <h1>
                Tonight
                <small>{SLOT_COUNT} slots · {snap.guests.filter((g) => !g.collectedAt).length} keys held</small>
              </h1>
              <div className="top-right">
                {snap.source === 'mock' && <span className="badge-sample">Sample data from the simulator</span>}
                {snap.source === 'firebase' && snap.gatewaySimulated && <span className="badge-sample">Firebase live · gateway simulated by bridge</span>}
                <Live snap={snap} />
              </div>
            </header>
            {actions && <SimulatorBar snap={snap} actions={actions} />}
            <BlowPanel snap={snap} />
            <Roster snap={snap} />
          </main>
          <aside className="side" aria-label="Locker and system">
            <Locker snap={snap} />
            <Nodes snap={snap} />
            <Metrics snap={snap} />
          </aside>
        </>
      )}
    </div>
  );
}
