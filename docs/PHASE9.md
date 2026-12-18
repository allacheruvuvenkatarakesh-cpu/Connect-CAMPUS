# Phase 9 — Physical LED gateway integration

> **The college's physical scrolling LED board is NOT connected.** Its controller model and a documented way to talk to it are unknown (see [PHASE9_HARDWARE_INFO_NEEDED.md](PHASE9_HARDWARE_INFO_NEEDED.md)). As the Phase 9 brief requires, this phase delivers the gateway **framework**, the **adapter interface**, a **mock controller adapter**, the **simulator** and the **operator tools**. It stops before any real controller communication. Every simulated result is labelled *simulated*.

## 1. What already existed (reused) and what is new

| Area | Reused from earlier phases | Added in Phase 9 |
|---|---|---|
| Gateways | `Gateway` model, registration with a hashed API key shown once, key rotation, `/gateway` Socket.IO channel, heartbeats (Phase 5) | Agent self-report (`agentInfo`), last connection test, `GET /gateways/:id/status`, `POST /gateways/:id/test-connection` |
| Jobs / delivery log | `PublishingLog`, which already has the six statuses with forward-only transitions, plus publish/retry/redelivery-on-reconnect (Phases 5–6) | `/api/led/jobs` API: duplicate prevention (request id + in-flight check), retry limit, job detail with evidence history, operator summary, one failure notification per job |
| Status honesty | `display_confirmed` only from evidence; simulated screens labelled (Phase 5) | Gateway reports carry `simulated`/`adapter`. A simulated adapter marks the job simulated. `display_confirmed` is accepted only from a real controller on a screen configured to confirm, with controller evidence. The implied *gateway received* step is recorded if a report overtakes it. |
| Screens | `controller` metadata, `integrationMode`, capabilities | `hardwareProfile`: each discovered fact with its confidence and source, readiness, missing list; `GET/PUT /screens/:id/hardware` |
| Gateway program | — (Phase 5 defined only the protocol) | **`gateway-agent/`**: the agent that runs on the LAN (queue, retries, adapters, simulator) |
| UI | Monitoring page (gateway registration and keys), Simulator, LED preview | **LED Operations** dashboard and **Hardware discovery** page |

## 2. Architecture

```
CampusConnect web app (React)
   │  LED Operations: send approved announcement to a screen, follow the job
   ▼
Backend API (Express)  /api/led/jobs ─► ledService.publishAnnouncement (approval rules)
   │                                     └► PublishingLog (QUEUED)
   ▼
Gateway communication service (gatewayService, Socket.IO "/gateway", gateway id + hashed key)
   │  gateway:publish ──────────────►  GATEWAY AGENT (PC / Raspberry Pi on the college LAN)
   │  ◄── ack {received, adapter, simulated}     validate → format → persistent queue
   │  ◄── gateway:delivery reports (outbox)      → controller adapter (controllers.json)
   │  gateway:test / heartbeat                         │
   ▼                                                   ▼
Delivery status (forward-only, evidence-based)   Controller-specific adapter
QUEUED → GATEWAY_RECEIVED → CONTROLLER_ACCEPTED       • mock (SIMULATED) ← Phase 9
       → DISPLAY_CONFIRMED | FAILED | UNKNOWN         • <vendor> (only with a documented SDK/API)
                                                       ▼
                                                 Existing LED controller → physical display
```

The gateway connects **outbound**, so the college network needs no open port. Controller-specific code lives only in `gateway-agent/src/adapters/` behind the `ControllerAdapter` interface.

## 3. Workflow and statuses

1. Staff create an announcement. 2. The Principal approves it. 3. The LED operator picks an approved screen (LED Operations → *Message preview and sending*, or the existing Publish page). 4. The backend creates the job (`PublishingLog`, **QUEUED**). 5. The gateway receives it (**GATEWAY_RECEIVED**). 6. The agent validates and formats the message. 7. The adapter sends it. With the mock, it is stored in memory and is **simulated**. 8. The agent reports **CONTROLLER_ACCEPTED** or **FAILED**. 9. The dashboard shows the result.

* **DISPLAY_CONFIRMED** needs a real (non-simulated) adapter, a screen marked *display confirmation supported*, and the controller's own confirmation. The mock never sends it, and the backend rejects it from simulated or unconfirmable sources.
* **UNKNOWN**: the gateway disconnected before reporting, or a browser simulator page didn't answer.
* Unapproved, rejected or expired announcements are refused (409) by the existing approval rules.

## 4. APIs (Phase 9)

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/api/gateways` | screens:monitor or announcements:publish | list (existing) |
| POST | `/api/gateways` | screens:manage | register; key shown once (existing) |
| GET | `/api/gateways/:id/status` | screens:monitor or announcements:publish | agent self-report, last communication, 24 h job counts, screens |
| POST | `/api/gateways/:id/test-connection` | hardware:manage or screens:manage, rate-limited | round trip to the agent and its adapters (`{ screenIds? }`); never sends content |
| GET | `/api/screens/:id/hardware` | screens:monitor or hardware:manage | discovery profile, readiness, labels, options |
| PUT | `/api/screens/:id/hardware` | hardware:manage | update facts `{ fields: { model: { value, status, source, note } }, checklist, notes }` |
| POST | `/api/led/jobs` | announcements:publish, rate-limited | `{ announcementId, screenIds, requestId? }`: 201 new jobs, 200 when the same `requestId` repeats, 409 `DUPLICATE_JOB` while one is in flight |
| GET | `/api/led/jobs` | screens:monitor or announcements:publish | `?pending=true&state=failed,unknown&screen&gateway&simulated&search&page&limit` |
| GET | `/api/led/jobs/:id` | same | job, evidence history, earlier attempts, `retryable`, `retriesLeft`, `physicalDisplayConfirmed` |
| POST | `/api/led/jobs/:id/retry` | announcements:publish, rate-limited | failed/unknown only; 409 `RETRY_LIMIT_REACHED` after `LED_MAX_RETRIES` |
| GET | `/api/led/summary` | screens:monitor or announcements:publish | operator dashboard data (`simulatorMode`, counts split real/simulated, gateways, screens + hardware readiness) |

`/api/display/publish` and `/api/display/deliveries` (Phase 5) remain as the older names for the same workflow. Details are in [API.md](API.md).

**New permission `hardware:manage`:** Super Admin and LED Operator. The Principal can view hardware information.

## 5. Gateway setup

See **[gateway-agent/README.md](../gateway-agent/README.md)**. In short:
1. As Super Admin, open **Monitoring → Register gateway** and copy the id and key (the key is shown once).
2. On a PC or Raspberry Pi on the LAN (Node.js 20+): `cd gateway-agent`, `npm install --omit=dev`, copy `.env.example` to `.env` and `controllers.example.json` to `controllers.json`, then fill them in.
3. Set the screen to *hardware* mode with this gateway (Screens → edit).
4. Run `npm run check`, then `npm start`. The dashboard shows the gateway **Connected · SIMULATED**.
5. To run it as a service: systemd (Linux) or Task Scheduler (Windows), as described in the README.

## 6. Environment variables

**Backend** (`backend/.env`): `GATEWAY_ACK_TIMEOUT_MS` (existing, 10000), `LED_MAX_RETRIES` (5), `LED_DUPLICATE_WINDOW_MINUTES` (10), `LED_RATE_LIMIT_PER_MINUTE` (20). The backend never stores controller passwords.

**Gateway agent** (`gateway-agent/.env`): `GATEWAY_SERVER_URL`, `GATEWAY_ID`, `GATEWAY_API_KEY` (required); `GATEWAY_ALLOW_INSECURE`, `GATEWAY_TLS_CA_FILE`, `GATEWAY_CONTROLLERS_FILE`, `GATEWAY_DATA_DIR`, `GATEWAY_HEARTBEAT_SECONDS` (30), `GATEWAY_MAX_ATTEMPTS` (5), `GATEWAY_RETRY_BASE_MS` (2000), `GATEWAY_RETRY_MAX_MS` (60000), `GATEWAY_QUEUE_LIMIT` (500), `GATEWAY_PREVIEW_PORT` (8787, localhost only; 0 = off), `GATEWAY_LOG_LEVEL`, `MOCK_CONTROLLER_MODE` (ok/offline/reject/slow/flaky), and `CONTROLLER_SECRET_*` for future real adapters.

## 7. Security and reliability

* **Gateway authentication:** a per-gateway random key, stored hashed and compared in constant time. Rotation cuts off old sessions at once. Disabling a gateway disconnects it. A gateway can only report on jobs sent through it.
* **Secrets:** environment only. The agent's logger redacts keys, tokens and passwords. `controllers.json` refuses secret-like settings. The hardware profile has no password fields.
* **Transport:** the agent requires `https://` unless explicitly allowed on a trusted LAN, always verifies TLS certificates, and supports a private CA.
* **Validation:** strict schemas for jobs, heartbeats (agent text sanitised), reports and hardware facts (IP, port, URL, pixel ranges, enums).
* **Rate limits:** job create/retry and connection tests per user, plus the global API limiter.
* **Audit:** `gateway.test`, `screen.hardware.update`, `announcement.publish`, `delivery.retry` (plus existing gateway register/rotate/update).
* **Reliability:** persistent offline queue and outbox (survive restarts and outages), exponential backoff with jitter and an attempt limit, duplicate prevention on both sides, `UNKNOWN` on disconnect, redelivery after reconnect (Phase 6), and one failure notification per job.
* **Safety:** no network scanning, no undocumented controller commands, and no advice to open cabinets. The discovery page says so prominently.

## 8. Simulator demonstration

1. Start the backend and frontend. Open **LED Operations**: it shows the purple **Simulator mode** banner.
2. Register a gateway, then start the agent with `MOCK_CONTROLLER_MODE=ok`. The gateway card shows **Connected** and **SIMULATED**. Press **Test connection**.
3. Choose an approved announcement and the hardware screen, then press **Send to screen**. The job goes *Queued → Gateway received → Controller accepted (simulated)*. On the gateway PC, the preview at **http://127.0.0.1:8787** draws it as a dot-matrix scrolling board labelled **SIMULATED CONTROLLER — NOT THE PHYSICAL BOARD**.
4. Restart the agent with `MOCK_CONTROLLER_MODE=offline` and send again. The job fails after the attempt limit with `CONTROLLER_UNREACHABLE`. Use **Retry** in the Failed tab, up to the limit.
5. Stop the agent while a job is at the gateway. The job becomes **Unknown** and the gateway goes **Offline**. Start the agent again and the gateway recovers.

Screenshots: `docs/screenshots/phase9/`.

## 9. Known limitations

* **No real controller adapter, and no physical hardware test.** See the hardware status document for exactly what is needed.
* LedArt Lite is not an integration path. Automating the phone app or copying its network traffic would be undocumented and is not done.
* If the board only accepts updates from the app or a USB stick, CampusConnect cannot update it automatically. Approved text would have to be entered manually, or a controller with a documented interface used.
* The agent was tested on Linux in the development environment. It uses only Node.js features that work on Windows and Raspberry Pi OS, but it hasn't been run on those machines here.
* The browser LED preview is an approximation. Fonts and Telugu rendering on the physical board depend on the controller.
* Database-backed tests (`tests/led.test.js`, 17 tests, and the earlier phases' integration tests) were **not run in the development environment**, because the MongoDB test binary download (fastdl.mongodb.org) is blocked there. Run `npm test` in `backend` on your PC.
