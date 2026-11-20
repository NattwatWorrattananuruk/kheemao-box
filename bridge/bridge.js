// KheeMao Box bridge: the only thing that writes to Firestore.
//
//   npm run mock   simulated gateway (node-01 + SIM node-02/03) -> Firestore
//   npm run mqtt   real gateway over MQTT -> Firestore
//
// Needs GOOGLE_APPLICATION_CREDENTIALS pointing at a service-account key that
// lives OUTSIDE the repo. Shapes follow dashboard/src/data/contract.md.
// All times are epoch milliseconds.

import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import readline from 'node:readline';

const MODE = process.argv.includes('--mqtt') ? 'mqtt' : 'mock';
const LIMIT_BAC = 0.2;
const LATCH_TIMEOUT_MS = 10_000;
const HEARTBEAT_MS = 5_000; // node status writes; keeps an hour of demo well inside the free quota

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('Set GOOGLE_APPLICATION_CREDENTIALS in bridge/.env to the service-account JSON path (outside the repo).');
  process.exit(1);
}
initializeApp({ credential: applicationDefault() });
const db = getFirestore();

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const hex = () => Math.floor(Math.random() * 256).toString(16).toUpperCase().padStart(2, '0');
const newTag = () => [hex(), hex(), hex(), hex()].join(':');
const log = (...a) => console.log(new Date().toLocaleTimeString('en-GB'), ...a);

// ---------- shared writers ----------

async function writeBlow(b) {
  const decision = b.decision;
  const batch = db.batch();
  batch.set(db.collection('blows').doc(), { ...b, written_at: Date.now() });
  if (b.bac != null) {
    batch.set(db.collection('guests').doc(b.tag_uid), { bac: b.bac, measured_at: b.ended_at }, { merge: true });
  }
  if (decision === 'release') {
    batch.set(db.collection('slots').doc(String(b.slot)), { tag_uid: b.tag_uid, latch_open: true, opened_at: Date.now() }, { merge: true });
  }
  await batch.commit();
  log(`blow  ${b.tag_uid} slot ${b.slot}: ${b.verdict} ${b.bac ?? '-'}‰ -> ${decision}`);
}

async function checkIn(tag, slot) {
  const batch = db.batch();
  batch.set(db.collection('guests').doc(tag), {
    slot, checked_in_at: Date.now(), bac: null, measured_at: null, collected_at: null,
  });
  batch.set(db.collection('slots').doc(String(slot)), { tag_uid: tag, latch_open: false, opened_at: null });
  await batch.commit();
  log(`check-in ${tag} -> slot ${slot}`);
}

async function collect(tag, slot) {
  const batch = db.batch();
  batch.set(db.collection('guests').doc(tag), { collected_at: Date.now() }, { merge: true });
  batch.set(db.collection('slots').doc(String(slot)), { tag_uid: null, latch_open: false, opened_at: null });
  await batch.commit();
  log(`collected ${tag} from slot ${slot}`);
}

async function writeNodes(nodes) {
  const batch = db.batch();
  const now = Date.now();
  for (const n of nodes) {
    batch.set(db.collection('nodes').doc(n.id), {
      label: n.label, sim: n.sim, last_seen: n.lastSeen, latency_ms: Math.round(n.latency),
      sent: n.sent, received: n.received, written_at: now,
    });
  }
  await batch.commit();
}

// ---------- mock gateway ----------

const CLASSES = ['breath_alcohol', 'breath_clean', 'air_fan', 'sanitizer', 'mouthwash'];

function profile(cls, p, bac) {
  const rise = Math.min(1, p * 3);
  const n = (s) => (Math.random() - 0.5) * s;
  switch (cls) {
    case 'breath_alcohol': return { mq3_bac: bac * rise, rh_pct: 55 + 33 * rise, mic_rms: 0.62 + n(0.14) };
    case 'breath_clean': return { mq3_bac: 0.01, rh_pct: 55 + 32 * rise, mic_rms: 0.6 + n(0.14) };
    case 'air_fan': return { mq3_bac: 0.01, rh_pct: 55 + n(1.5), mic_rms: 0.78 + n(0.26) };
    case 'sanitizer': return { mq3_bac: p < 0.3 ? 0.95 * rise : 0.95 - p * 0.6, rh_pct: 57, mic_rms: p < 0.25 ? 0.45 : 0.04 };
    default: return { mq3_bac: 0.92 * rise, rh_pct: 55 + 30 * rise, mic_rms: 0.58 + n(0.14) };
  }
}

function samples(cls, bac) {
  // 6 quiet + 38 blowing + 16 settling samples at 10 Hz, like the node will send.
  const out = [];
  let last = { mq3_bac: 0.01, rh_pct: 55, mic_rms: 0.03 };
  for (let i = 0; i < 60; i++) {
    const blowing = i >= 6 && i < 44;
    const s = blowing
      ? profile(cls, (i - 6) / 38, bac)
      : { mq3_bac: last.mq3_bac * 0.9 + 0.001, rh_pct: last.rh_pct * 0.92 + 55 * 0.08, mic_rms: 0.03 + Math.random() * 0.03 };
    last = s;
    out.push({ mq3_bac: +Math.max(0, s.mq3_bac).toFixed(3), rh_pct: +s.rh_pct.toFixed(1), mic_rms: +Math.max(0, s.mic_rms).toFixed(3), blowing });
  }
  return out;
}

function classify(cls) {
  const probs = {};
  let rest = 1 - rand(0.82, 0.96);
  probs[cls] = 1 - rest;
  const others = CLASSES.filter((c) => c !== cls);
  others.forEach((c, i) => {
    const share = i === others.length - 1 ? rest : rest * rand(0.2, 0.6);
    probs[c] = +share.toFixed(3);
    rest -= share;
  });
  probs[cls] = +probs[cls].toFixed(3);
  return probs;
}

async function runMock() {
  const now = Date.now();
  const min = 60_000;
  const guests = [
    { tag: '04:A3:F2:19', slot: 2, bac: 0.5, measured: now - 4 * min },
    { tag: '7C:11:9E:42', slot: 1, bac: 0.31, measured: now - 9 * min },
    { tag: 'B2:40:0D:7A', slot: 4, bac: 0.24, measured: now - 22 * min },
  ];
  const held = new Map(guests.map((g) => [g.slot, g]));
  const nodes = [
    { id: 'node-01', label: 'Breath port', sim: false, sent: 0, received: 0, latency: 44, lastSeen: now },
    { id: 'node-02', label: 'Breath port B', sim: true, sent: 0, received: 0, latency: 41, lastSeen: now },
    { id: 'node-03', label: 'Breath port C', sim: true, sent: 0, received: 0, latency: 49, lastSeen: now },
  ];
  let busy = false;

  log('mock: resetting Firestore collections');
  for (const c of ['guests', 'slots', 'blows', 'nodes']) {
    const qs = await db.collection(c).get();
    const batch = db.batch();
    qs.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  const seed = db.batch();
  for (const g of guests) {
    seed.set(db.collection('guests').doc(g.tag), {
      slot: g.slot, checked_in_at: now - rand(90, 200) * min, bac: g.bac, measured_at: g.measured, collected_at: null,
    });
  }
  for (let s = 1; s <= 4; s++) {
    seed.set(db.collection('slots').doc(String(s)), { tag_uid: held.get(s)?.tag ?? null, latch_open: false, opened_at: null });
  }
  // `simulated: true` makes the dashboard say the gateway is the mock bridge.
  seed.set(db.collection('metrics').doc('gateway'), { boot_at: now, ai_accuracy: 0.91, ai_accuracy_sample: true, simulated: true });
  await seed.commit();

  // 10 Hz packets per node are counted here; Firestore only gets a heartbeat.
  setInterval(() => {
    for (const n of nodes) {
      n.sent += 1;
      if (Math.random() > 0.008) {
        n.received += 1;
        n.latency = n.latency * 0.9 + rand(34, 56) * 0.1;
        n.lastSeen = Date.now();
      }
    }
  }, 100);
  const beat = () => writeNodes(nodes).catch((e) => log('node write failed:', e.message));
  beat();
  setInterval(beat, HEARTBEAT_MS);

  const bacNow = (g) => (g.bac == null ? 0 : Math.max(0, g.bac - 0.15 * ((Date.now() - g.measured) / 3_600_000)));

  // target: 'high' = most drunk guest, 'low' = guest closest to clear, otherwise random.
  async function blow(cls = pick(CLASSES), target) {
    if (busy) return log('a blow is already running');
    const list = [...held.values()].sort((x, y) => bacNow(y) - bacNow(x));
    const g = target === 'high' ? list[0] : target === 'low' ? list[list.length - 1] : pick(list);
    if (!g) return log('no keys held; press c to check one in');
    busy = true;
    const startedAt = Date.now();
    const hours = (startedAt - g.measured) / 3_600_000;
    const current = g.bac == null ? rand(0.05, 0.55) : Math.max(0.02, g.bac - 0.15 * hours);
    const probs = classify(cls);
    const verdict = Object.entries(probs).sort((a, b) => b[1] - a[1])[0][0];
    let bac = null;
    let decision = 'retry';
    if (verdict === 'breath_alcohol' || verdict === 'breath_clean') {
      bac = verdict === 'breath_clean' ? 0 : +current.toFixed(3);
      decision = bac <= LIMIT_BAC ? 'release' : 'hold';
      g.bac = bac;
      g.measured = Date.now();
    }
    await writeBlow({
      node_id: 'node-01', tag_uid: g.tag, slot: g.slot, started_at: startedAt, ended_at: Date.now(),
      samples: samples(cls, current), class_probs: probs, verdict, bac, decision,
    });
    if (decision === 'release') {
      setTimeout(async () => {
        held.delete(g.slot);
        await collect(g.tag, g.slot);
      }, LATCH_TIMEOUT_MS);
    }
    busy = false;
  }

  async function checkInNext() {
    const slot = [1, 2, 3, 4].find((s) => !held.has(s));
    if (!slot) return log('all 4 slots are full');
    const g = { tag: newTag(), slot, bac: null, measured: null };
    held.set(slot, g);
    await checkIn(g.tag, slot);
  }

  // Keys for driving the demo from the terminal.
  const keys = { b: () => blow(), a: () => blow('breath_alcohol', 'high'), n: () => blow('breath_clean', 'low'), f: () => blow('air_fan'), s: () => blow('sanitizer', 'low'), m: () => blow('mouthwash'), c: checkInNext };
  if (process.stdin.isTTY) {
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.on('keypress', (_, k) => {
      if (k.ctrl && k.name === 'c') process.exit(0);
      keys[k.name]?.().catch((e) => log('error:', e.message));
    });
  } else {
    // Piped input: one key per line.
    readline.createInterface({ input: process.stdin }).on('line', (l) => keys[l.trim()]?.().catch((e) => log('error:', e.message)));
  }
  // --auto[=seconds]: run a random blow on a timer, for an unattended demo.
  const auto = process.argv.find((a) => a.startsWith('--auto'));
  if (auto) {
    const every = Number(auto.split('=')[1]) || 20;
    setInterval(() => (held.size ? blow() : checkInNext()).catch((e) => log('error:', e.message)), every * 1000);
    log(`auto: a blow every ${every} s`);
  }
  log('mock gateway running. Keys: c check in | b random blow | a alcohol | n no alcohol | f fan | s sanitizer | m mouthwash | ctrl+c quit');
}

// ---------- real gateway over MQTT ----------

async function runMqtt() {
  const { default: mqtt } = await import('mqtt');
  const url = process.env.MQTT_URL || 'mqtt://localhost:1883';
  const client = mqtt.connect(url, {
    username: process.env.MQTT_USER || undefined,
    password: process.env.MQTT_PASS || undefined,
  });
  const nodes = new Map(); // node_id -> counters
  const slotTag = new Map();

  client.on('connect', () => {
    log(`mqtt: connected to ${url}`);
    client.subscribe(['kheemao/node/+/telemetry', 'kheemao/gateway/blow', 'kheemao/gateway/slot']);
  });
  client.on('error', (e) => log('mqtt error:', e.message));

  client.on('message', async (topic, buf) => {
    let m;
    try { m = JSON.parse(buf.toString()); } catch { return log(`bad JSON on ${topic}`); }
    try {
      if (topic.endsWith('/telemetry')) {
        const id = m.node_id;
        if (!id) return;
        const n = nodes.get(id) ?? { id, label: m.label ?? id, sim: !!m.sim, sent: 0, received: 0, latency: 0, lastSeen: 0, lastSeq: null };
        // Sent is inferred from the node's sequence numbers, so gaps count as lost packets.
        n.sent += n.lastSeq == null ? 1 : Math.max(1, m.seq - n.lastSeq);
        n.lastSeq = m.seq;
        n.received += 1;
        if (m.ts) n.latency = n.latency ? n.latency * 0.9 + (Date.now() - m.ts) * 0.1 : Date.now() - m.ts;
        n.lastSeen = Date.now();
        nodes.set(id, n);
      } else if (topic === 'kheemao/gateway/blow') {
        await writeBlow(m);
      } else if (topic === 'kheemao/gateway/slot') {
        // { slot, tag_uid, event: "check_in" | "collect" }
        if (m.event === 'check_in') { slotTag.set(m.slot, m.tag_uid); await checkIn(m.tag_uid, m.slot); }
        if (m.event === 'collect') { await collect(m.tag_uid ?? slotTag.get(m.slot), m.slot); slotTag.delete(m.slot); }
      }
    } catch (e) {
      log(`write failed for ${topic}:`, e.message);
    }
  });

  await db.collection('metrics').doc('gateway').set({ boot_at: Date.now(), simulated: false }, { merge: true });
  setInterval(() => {
    if (nodes.size) writeNodes([...nodes.values()]).catch((e) => log('node write failed:', e.message));
  }, HEARTBEAT_MS);
}

(MODE === 'mqtt' ? runMqtt() : runMock()).catch((e) => {
  console.error(e);
  process.exit(1);
});
