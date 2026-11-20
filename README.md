# KheeMao Box

Smart key locker with a breath-alcohol check. CEDT Embedded Systems project by team CoreCarbon.

| Folder | What it is |
|---|---|
| `dashboard/` | React + Vite dashboard (Event Wristband design). Live at https://embedded-285da.web.app |
| `bridge/` | Node bridge. The only writer to Firestore: mock gateway or real gateway over MQTT |
| `dashboard/src/data/contract.md` | Message and Firestore shapes for the Gateway and Sensor Node |
| `docs/` | Checkpoint run guide |

Secrets (`.env`, `.env.local`, Firebase service-account keys) are never committed. Copy the `.env.example` files instead.
