// Live source: reads what the gateway writes to Firestore (see contract.md)
// and maps it to the same store shape the simulator emits.

import { initializeApp } from 'firebase/app';
import { collection, doc, getDoc, getFirestore, limit, onSnapshot, orderBy, query } from 'firebase/firestore';

const ms = (v) => (v == null ? null : typeof v === 'number' ? v : v.toMillis?.() ?? Number(v));

export function createFirebaseSource() {
  const app = initializeApp({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  });
  const db = getFirestore(app);
  const listeners = new Set();
  const state = { guests: [], nodes: [], lastBlow: null, slots: [], metrics: {}, lastPacketAt: 0, trace: [], cloudLat: [] };

  // Cloud -> dashboard latency: bridge write time vs. when this browser got the change.
  // The first snapshot of each listener replays old docs, so it is skipped.
  const primed = new Set();
  function noteLatency(qs, key) {
    if (!primed.has(key)) return primed.add(key);
    if (qs.metadata.hasPendingWrites || qs.metadata.fromCache) return;
    for (const ch of qs.docChanges()) {
      const w = ch.doc.data().written_at;
      if (ch.type !== 'removed' && w) {
        state.cloudLat.push(Math.max(0, Date.now() - w));
        if (state.cloudLat.length > 30) state.cloudLat.shift();
      }
    }
  }

  function emit() {
    const now = Date.now();
    const latch = state.slots.find((s) => s.latch_open);
    const lat = state.cloudLat;
    const snap = {
      source: 'firebase',
      now,
      realNow: now,
      speed: 1,
      lastPacketAt: state.lastPacketAt,
      trace: state.trace,
      blow: { phase: 'idle' },
      lastBlow: state.lastBlow,
      latch: latch ? { slot: Number(latch.id), secondsLeft: latch.opened_at ? Math.max(0, 10 - (now - latch.opened_at) / 1000) : null } : null,
      gatewaySimulated: !!state.metrics.simulated,
      guests: state.guests,
      nodes: state.nodes,
      metrics: {
        // Simulated nodes (sim: true) show in the node list but stay out of the real metrics.
        latencyMs: (() => {
          const xs = state.nodes.filter((n) => !n.sim).map((n) => n.latencyMs).filter((v) => v != null);
          return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
        })(),
        deliveredPct: (() => {
          const real = state.nodes.filter((n) => !n.sim);
          const s = real.reduce((a, n) => a + (n.sent || 0), 0);
          const r = real.reduce((a, n) => a + (n.received || 0), 0);
          return s ? (r / s) * 100 : null;
        })(),
        uptimeMs: state.metrics.boot_at ? now - ms(state.metrics.boot_at) : null,
        aiAccuracy: state.metrics.ai_accuracy ?? null,
        aiAccuracySample: !!state.metrics.ai_accuracy_sample,
        roomAirV: state.metrics.mq135_ao_v ?? null, // MQ-135 on the gateway, volts as stored
        cloudLatencyMs: lat.length ? lat.reduce((a, b) => a + b, 0) / lat.length : null,
      },
    };
    listeners.forEach((fn) => fn(snap));
  }

  const unsubs = [
    onSnapshot(collection(db, 'guests'), (qs) => {
      state.guests = qs.docs.map((d) => {
        const g = d.data();
        return {
          tag: d.id, slot: g.slot, checkedInAt: ms(g.checked_in_at),
          bac: g.bac ?? null, measuredAt: ms(g.measured_at), collectedAt: ms(g.collected_at),
        };
      });
      emit();
    }),
    onSnapshot(collection(db, 'nodes'), (qs) => {
      noteLatency(qs, 'nodes');
      state.nodes = qs.docs.map((d) => {
        const n = d.data();
        const lastSeen = ms(n.last_seen) ?? 0;
        state.lastPacketAt = Math.max(state.lastPacketAt, lastSeen);
        return {
          id: d.id, label: n.label ?? d.id, sim: !!n.sim, sent: n.sent, received: n.received,
          latencyMs: n.latency_ms ?? null,
          deliveredPct: n.sent ? (n.received / n.sent) * 100 : null,
          online: Date.now() - lastSeen < 10_000,
        };
      });
      emit();
    }),
    onSnapshot(query(collection(db, 'blows'), orderBy('ended_at', 'desc'), limit(1)), (qs) => {
      noteLatency(qs, 'blows');
      const d = qs.docs[0];
      if (d) {
        const b = d.data();
        state.lastBlow = {
          tag: b.tag_uid, slot: b.slot, nodeId: b.node_id, probs: b.class_probs ?? {},
          verdict: b.verdict, bac: b.bac ?? null, decision: b.decision,
          endedAt: ms(b.ended_at), durationS: (ms(b.ended_at) - ms(b.started_at)) / 1000,
        };
        state.trace = (b.samples ?? []).map((s) => ({ mq3: s.mq3_bac, rh: s.rh_pct, mic: s.mic_rms * 100, inBlow: !!s.blowing, air: s.mq135_ao_v ?? null }));
      }
      emit();
    }),
    onSnapshot(collection(db, 'slots'), (qs) => {
      state.slots = qs.docs.map((d) => ({ id: d.id, ...d.data() }));
      emit();
    }),
    onSnapshot(doc(db, 'metrics', 'gateway'), (d) => {
      state.metrics = d.data() ?? {};
      emit();
    }),
  ];
  const clock = setInterval(emit, 1000); // keeps time-to-clear and packet age moving

  return {
    subscribe(fn) {
      listeners.add(fn);
      emit();
      return () => listeners.delete(fn);
    },
    stop() {
      unsubs.forEach((u) => u());
      clearInterval(clock);
    },
    actions: null, // the gateway drives the hardware; no demo controls on live data
    // One-off read of saved blows by document id (the scenario panel). Missing ids come back null.
    async loadBlows(ids) {
      const snaps = await Promise.all(ids.map((id) => getDoc(doc(db, 'blows', id))));
      return snaps.map((d) => {
        if (!d.exists()) return null;
        const b = d.data();
        return {
          id: d.id, endedAt: ms(b.ended_at), decision: b.decision, verdict: b.verdict,
          bac: b.bac ?? null, pValid: b.class_probs?.valid_breath ?? null,
          samples: (b.samples ?? []).map((s) => ({
            mq3: s.mq3_bac ?? null, air: s.mq135_ao_v ?? null, mic: (s.mic_rms ?? 0) * 100,
            rh: s.rh_pct ?? null, inBlow: !!s.blowing,
          })),
        };
      });
    },
  };
}
