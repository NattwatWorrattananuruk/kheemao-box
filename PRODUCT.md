# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite, Firebase (Firestore/Realtime DB as the cloud storage for raw data, plus Firebase Hosting). Chosen by the user.

## Users

Primary: the event organizer or venue owner (party, bar, nightlife venue, event), watching the dashboard on a laptop or tablet left open at the counter during the event. Their job: see which guests have deposited keys, which guests have blown and with what result, and when each guest is expected to be sober enough to get their key back.

Secondary: course examiners at the final demo (Tue 8 Dec 2026), who score UX ("intuitive, minimal instruction, clear and useful alerts").

## Product Purpose

KheeMao Box is a smart key locker that prevents drunk driving. Guests deposit their car key (identified by RFID tag) before drinking. To get it back they must blow into a breath sensor; the locker opens only when an on-device AI classifier on the gateway confirms the blow is a genuine breath and the calibrated alcohol reading is under the legal limit. A Widmark-style decay estimate predicts when each guest will be ready. Success: organizers always know each guest's status and ETA, and no key is returned to someone over the limit.

## Positioning

Not a breathalyzer alone: the key is physically held, and release is gated by an AI blow-validity check that rejects fan air, plain breath, sanitizer spray and mouthwash masking.

## Operating Context

- Hardware (final list, "อุปกรณ์ อ้วน"): sensor node with MQ-3 (alcohol), SHT31 (temp/humidity), KY-037 microphone (blow detection); gateway with KY-032 obstacle sensor (someone at the blow port), RC522 RFID, MG90S servo latch, LCD. No microswitch, no IR break-beam, no PIR, no ToF, no BMP280.
- Slot occupancy is inferred from RFID deposit/return events, not sensed.
- Data path: sensor node → gateway (ESP32) → Firebase → dashboard. Discord webhook notifications for deposit, blow result, and ETA.
- Until hardware is ready, a simulator writes the same message format; it must also run as ≥2 simulated sensor nodes with `node_id` (scores Scalability).
- Venue lighting is dim; laptop/tablet at a counter.

## Capabilities and Constraints

- Dashboard reads from cloud storage (course requirement M5).
- Every message carries `node_id`; dashboard shows per-node status.
- Blow classes: valid ethanol blow, plain air (fan), humid breath (no alcohol), sanitizer/alcohol spray, mint/mouthwash masking.
- Useful for grading: show end-to-end latency, uptime, and AI accuracy measured from real data.
- Timeline: checkpoint video Fri 20 Nov 2026 (end-to-end flow), final demo Tue 8 Dec 2026.
- No secrets (Firebase keys, webhook URLs) committed to the repo.
- Undecided: number of locker slots (assume 4 for now), legal BAC threshold value used.

## Brand Commitments

Name: KheeMao Box (team CoreCarbon). UI language: English. No logo or other assets exist.

## Evidence on Hand

Project proposal PDF in repo root. No real sensor data, no user testimonials, no measured accuracy yet; do not fabricate them. All dashboard data is simulated until hardware integration.

## Product Principles

1. Safety status is never ambiguous: a guest is either clear to drive or not, and why.
2. Glanceable from across a counter in a dim room.
3. Honest about uncertainty: ETA is an estimate, AI verdicts show confidence, simulated data is labeled as such.
4. Every number on screen comes from the cloud record, so the demo proves the data path.
