# Data contract (draft for Gateway / Sensor Node owners)

Every message carries `node_id`. Times are epoch milliseconds.

## Node -> Gateway (MQTT `kheemao/node/<node_id>/telemetry`, 10 Hz while awake)
```json
{ "node_id": "node-01", "seq": 1823, "ts": 1763650000000,
  "mq3_raw": 1710, "mq3_bac": 0.31, "temp_c": 29.4, "rh_pct": 86.5, "mic_rms": 0.62 }
```

## Gateway -> Firestore
| Collection | Doc id | Fields |
|---|---|---|
| `nodes` | node_id | `sim` bool, `label`, `last_seen`, `latency_ms`, `sent`, `received` |
| `guests` | tag_uid | `slot`, `checked_in_at`, `bac` (last blow), `measured_at`, `collected_at` (null while held) |
| `blows` | auto | `node_id`, `tag_uid`, `slot`, `started_at`, `ended_at`, `class_probs` {breath_alcohol, breath_clean, air_fan, sanitizer, mouthwash}, `verdict`, `bac`, `decision` (release / hold / retry) |
| `slots` | "1".."4" | `tag_uid` or null, `latch_open` bool, `opened_at` |
| `metrics` | `gateway` | `boot_at`, `ai_accuracy` (test set), `latency_ms_avg` |

The dashboard computes time-to-clear itself from `bac`, `measured_at` and the elimination rate in `src/data/model.js`.
