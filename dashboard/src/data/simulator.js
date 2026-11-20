// Mock data source. Stands in for node-01 (the physical breath port),
// two simulated nodes, and the gateway, until the real hardware is wired up.
// It emits the same store shape the Firebase source produces.

import { CLASSES, LATCH_TIMEOUT_S, LIMIT_BAC, SLOT_COUNT, bacAt } from './model';

const TICK_MS = 100;
const TRACE_LEN = 90; // 9 s of node-01 samples on screen
const BLOW = { lead: 6, active: 38, tail: 16 }; // ticks: before / during / after the blow

const rand = (a, b) => a + Math.random() * (b - a);
const noise = (s) => (Math.random() - 0.5) * s;
const hex = () => Math.floor(Math.random() * 256).toString(16).toUpperCase().padStart(2, '0');
const newTag = () => [hex(), hex(), hex(), hex()].join(':');

// Sensor profile per class while air is moving (0..1 progress through the blow).
function profile(cls, p, bac) {
  const rise = Math.min(1, p * 3); // reaches peak a third of the way in
  switch (cls) {
    case 'breath_alcohol':
      return { mq3: bac * rise, rh: 55 + 33 * rise, mic: 62 + noise(14) };
    case 'breath_clean':
      return { mq3: 0.01, rh: 55 + 32 * rise, mic: 60 + noise(14) };
    case 'air_fan':
      return { mq3: 0.01, rh: 55 + noise(1.5), mic: 78 + noise(26) };
    case 'sanitizer':
      return { mq3: p < 0.3 ? 0.95 * rise : 0.95 - p * 0.6, rh: 57, mic: p < 0.25 ? 45 : 4 };
    case 'mouthwash':
      return { mq3: 0.92 * rise, rh: 55 + 30 * rise, mic: 58 + noise(14) };
    default:
      return { mq3: 0, rh: 55, mic: 3 };
  }
}

function classProbs(cls) {
  // A plausible, imperfect classifier: the true class wins, the rest share the remainder.
  const top = rand(0.82, 0.96);
  let rest = 1 - top;
  const probs = {};
  const others = CLASSES.filter((c) => c.id !== cls);
  others.forEach((c, i) => {
    const share = i === others.length - 1 ? rest : rest * rand(0.2, 0.6);
    probs[c.id] = share;
    rest -= share;
  });
  probs[cls] = top;
  return probs;
}

export function createSimulator() {
  const realStart = Date.now();
  let speed = 1;
  let simOffset = 0; // extra simulated ms from speed-ups
  let lastReal = realStart;
  const simNow = () => Date.now() + simOffset;

  const t0 = Date.now();
  const min = 60_000;
  const guests = [
    { tag: '04:A3:F2:19', slot: 2, checkedInAt: t0 - 95 * min, bac: 0.5, measuredAt: t0 - 4 * min, collectedAt: null },
    { tag: '7C:11:9E:42', slot: 1, checkedInAt: t0 - 140 * min, bac: 0.31, measuredAt: t0 - 9 * min, collectedAt: null },
    { tag: 'B2:40:0D:7A', slot: 4, checkedInAt: t0 - 210 * min, bac: 0.24, measuredAt: t0 - 22 * min, collectedAt: null },
    { tag: '5E:77:C1:03', slot: 3, checkedInAt: t0 - 260 * min, bac: 0.12, measuredAt: t0 - 31 * min, collectedAt: t0 - 18 * min },
  ];

  const nodes = [
    { id: 'node-01', label: 'Breath port', sim: false, sent: 0, received: 0, latencies: [], lastSeen: 0, period: 1 },
    { id: 'node-02', label: 'Breath port B', sim: true, sent: 0, received: 0, latencies: [], lastSeen: 0, period: 10 },
    { id: 'node-03', label: 'Breath port C', sim: true, sent: 0, received: 0, latencies: [], lastSeen: 0, period: 10 },
  ];

  const trace = [];
  let blow = null; // { tag, slot, cls, bac, tick, phase, probs, decision, startedAt }
  let lastBlow = null;
  let latch = null; // { slot, openedAt }
  let tick = 0;
  let lastPacketAt = Date.now();
  const listeners = new Set();
  let snapshot = null;

  function sample() {
    if (blow && blow.tick >= BLOW.lead && blow.tick < BLOW.lead + BLOW.active) {
      const p = (blow.tick - BLOW.lead) / BLOW.active;
      return profile(blow.cls, p, blow.bac);
    }
    const prev = trace[trace.length - 1];
    // Ambient drift; after a blow, values relax back toward the room.
    return {
      mq3: prev ? prev.mq3 * 0.9 + 0.01 * 0.1 : 0.01,
      rh: prev ? prev.rh * 0.92 + 55 * 0.08 + noise(0.4) : 55,
      mic: 3 + Math.abs(noise(4)),
    };
  }

  function step() {
    const realNow = Date.now();
    simOffset += (realNow - lastReal) * (speed - 1);
    lastReal = realNow;
    tick += 1;

    for (const n of nodes) {
      if (tick % n.period) continue;
      n.sent += 1;
      if (Math.random() < 0.008) continue; // dropped packet
      n.received += 1;
      const lat = n.sim ? rand(32, 58) : rand(36, 52);
      n.latencies.push(lat);
      if (n.latencies.length > 50) n.latencies.shift();
      n.lastSeen = realNow;
      lastPacketAt = realNow;
    }

    const s = sample();
    trace.push({
      mq3: Math.max(0, s.mq3 + noise(0.006)),
      rh: Math.min(100, Math.max(0, s.rh)),
      mic: Math.min(100, Math.max(0, s.mic)),
      inBlow: !!blow && blow.tick >= BLOW.lead && blow.tick < BLOW.lead + BLOW.active,
    });
    if (trace.length > TRACE_LEN) trace.shift();

    if (blow) {
      blow.tick += 1;
      if (blow.tick === BLOW.lead + BLOW.active) finishBlow();
      if (blow.tick >= BLOW.lead + BLOW.active + BLOW.tail) blow = null;
    }

    if (latch && (realNow - latch.openedAt) / 1000 >= LATCH_TIMEOUT_S) {
      const g = guests.find((x) => x.slot === latch.slot && !x.collectedAt);
      if (g) g.collectedAt = simNow();
      latch = null;
    }
    emit();
  }

  function finishBlow() {
    const probs = classProbs(blow.cls);
    const verdict = Object.entries(probs).sort((a, b) => b[1] - a[1])[0][0];
    const g = guests.find((x) => x.tag === blow.tag);
    let decision = 'retry';
    let bac = null;
    if (verdict === 'breath_alcohol' || verdict === 'breath_clean') {
      bac = verdict === 'breath_clean' ? 0 : blow.bac;
      g.bac = bac;
      g.measuredAt = simNow();
      decision = bac <= LIMIT_BAC ? 'release' : 'hold';
    }
    if (decision === 'release') latch = { slot: g.slot, openedAt: Date.now() };
    lastBlow = {
      tag: blow.tag, slot: blow.slot, nodeId: 'node-01', probs, verdict, bac, decision,
      endedAt: simNow(), durationS: (BLOW.active * TICK_MS) / 1000,
    };
    blow.phase = 'done';
  }

  function emit() {
    const now = simNow();
    const allLat = nodes.flatMap((n) => n.latencies);
    const sent = nodes.reduce((a, n) => a + n.sent, 0);
    const received = nodes.reduce((a, n) => a + n.received, 0);
    snapshot = {
      source: 'mock',
      now,
      realNow: Date.now(),
      speed,
      lastPacketAt,
      trace: trace.slice(),
      blow: blow
        ? { phase: blow.phase === 'done' ? 'done' : 'sampling', tag: blow.tag, slot: blow.slot }
        : { phase: 'idle' },
      lastBlow,
      latch: latch ? { slot: latch.slot, secondsLeft: Math.max(0, LATCH_TIMEOUT_S - (Date.now() - latch.openedAt) / 1000) } : null,
      guests: guests.map((g) => ({ ...g })),
      nodes: nodes.map((n) => ({
        id: n.id, label: n.label, sim: n.sim,
        latencyMs: n.latencies.length ? n.latencies.reduce((a, b) => a + b, 0) / n.latencies.length : null,
        deliveredPct: n.sent ? (n.received / n.sent) * 100 : null,
        online: Date.now() - n.lastSeen < 3000,
      })),
      metrics: {
        latencyMs: allLat.length ? allLat.reduce((a, b) => a + b, 0) / allLat.length : null,
        deliveredPct: sent ? (received / sent) * 100 : null,
        uptimeMs: Date.now() - realStart + 6 * 3_600_000 + 12 * 60_000,
        aiAccuracy: 0.91,
      },
    };
    listeners.forEach((fn) => fn(snapshot));
  }

  const timer = setInterval(step, TICK_MS);
  for (let i = 0; i < TRACE_LEN; i++) step();

  const held = () => guests.filter((g) => !g.collectedAt);

  return {
    subscribe(fn) {
      listeners.add(fn);
      if (snapshot) fn(snapshot);
      return () => listeners.delete(fn);
    },
    stop() { clearInterval(timer); },
    actions: {
      checkIn() {
        const used = new Set(held().map((g) => g.slot));
        const slot = [...Array(SLOT_COUNT)].map((_, i) => i + 1).find((s) => !used.has(s));
        if (!slot) return { error: `All ${SLOT_COUNT} slots are full. Release a key first.` };
        guests.push({ tag: newTag(), slot, checkedInAt: simNow(), bac: null, measuredAt: null, collectedAt: null });
        emit();
        return { ok: true };
      },
      blow(tag, cls, bac) {
        if (blow) return { error: 'A blow is already being read.' };
        const g = held().find((x) => x.tag === tag);
        if (!g) return { error: 'That guest has no key in the locker.' };
        const current = bacAt(g, simNow());
        const target = bac ?? (current != null && current > 0 ? current : rand(0.05, 0.55));
        blow = { tag, slot: g.slot, cls, bac: Math.max(0.02, target), tick: 0, phase: 'sampling' };
        emit();
        return { ok: true };
      },
      setSpeed(n) { speed = n; emit(); },
    },
  };
}
