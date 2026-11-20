// Shared rules the UI and every data source agree on.
// LIMIT_BAC and ELIMINATION are placeholders until the team fixes them.

export const LIMIT_BAC = 0.2; // per mille; at or below this the key may be released
export const ELIMINATION = 0.15; // per mille per hour (Widmark beta, typical adult)
export const SLOT_COUNT = 4;
export const SCALE_MIN = 120; // wristband scale: now .. +120 min
export const LATCH_TIMEOUT_S = 10; // M7: latch closes itself after this

export const CLASSES = [
  { id: 'breath_alcohol', label: 'Breath with alcohol', valid: true },
  { id: 'breath_clean', label: 'Breath, no alcohol', valid: true },
  { id: 'air_fan', label: 'Fan or plain air', valid: false },
  { id: 'sanitizer', label: 'Sanitizer spray', valid: false },
  { id: 'mouthwash', label: 'Mouthwash', valid: false },
];
export const classById = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

/** BAC now, decayed from the last measurement. */
export function bacAt(guest, now) {
  if (guest.bac == null) return null;
  const hours = (now - guest.measuredAt) / 3_600_000;
  return Math.max(0, guest.bac - ELIMINATION * hours);
}

/** Minutes until the guest is at or below the limit (0 = clear now). */
export function minutesToClear(bac) {
  if (bac == null) return null;
  return Math.max(0, ((bac - LIMIT_BAC) / ELIMINATION) * 60);
}

/** clear | soon | over | unread | collected */
export function guestState(guest, now) {
  if (guest.collectedAt) return 'collected';
  const m = minutesToClear(bacAt(guest, now));
  if (m == null) return 'unread';
  if (m === 0) return 'clear';
  return m <= 60 ? 'soon' : 'over';
}

export function fmtDuration(min) {
  if (min == null) return '—';
  if (min < 1) return 'now';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h ${String(m).padStart(2, '0')} m` : `${m} min`;
}

export function fmtClock(ts) {
  return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function shortTag(tag) {
  return tag.split(':').slice(0, 2).join(':');
}
