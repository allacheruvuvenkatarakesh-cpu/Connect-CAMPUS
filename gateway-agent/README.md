# CampusConnect LED gateway agent

A small program that runs **on the college network**, on a Windows PC or Raspberry Pi that stays switched on. It keeps an **outbound** encrypted connection to the CampusConnect backend, so the college network needs no inbound ports. It receives LED jobs **only for announcements that were approved and published by an LED operator**, queues them, hands them to a **controller adapter**, and reports back what really happened.

> **Status (Phase 9):** only the **MOCK (simulated) adapter** is installed. **No physical LED board is addressed by this software yet.** Your controller's model and a documented way to talk to it are still unknown (see `docs/PHASE9_HARDWARE_INFO_NEEDED.md`). Every result from the mock adapter is labelled *simulated* in CampusConnect.

## How it works

```
CampusConnect backend ──(wss, gateway id + key)──► gateway agent ──► controller adapter ──► LED controller
      ▲                                                 │                (mock = in memory)
      └──────── delivery reports (kept offline) ────────┘
```

| Stage | Who decides | Meaning |
|---|---|---|
| queued | backend | job created for an approved announcement |
| gateway_received | agent ack | the agent validated and queued the job |
| accepted_by_controller | adapter | the controller acknowledged the content (**simulated** with the mock) |
| display_confirmed | real controller only | only if the controller can genuinely confirm display; the mock never sends it, and the backend refuses it from simulated or unconfirmable sources |
| failed | adapter / agent | permanent refusal, or temporary errors beyond `GATEWAY_MAX_ATTEMPTS` |
| unknown | backend | the gateway disconnected before reporting |

* **Offline queue:** jobs and unsent reports are kept in `data/state.json` (file mode 600). They survive restarts and network outages and are sent when the connection returns.
* **Duplicate prevention:** a job id already queued or handled within 7 days is acknowledged as a duplicate and not sent twice.
* **Retries:** a temporary controller error waits `GATEWAY_RETRY_BASE_MS × 2^(attempt−1)` (plus jitter, capped at `GATEWAY_RETRY_MAX_MS`) before the next try. After `GATEWAY_MAX_ATTEMPTS` the job is reported as failed.
* **Formatting:** text is cleaned (control and bidirectional characters removed). It is **never shortened**: text longer than the controller accepts is refused with a clear reason. Colours are mapped to the controller's palette and every change is reported as a warning.
* **No adapter = no delivery:** a job for a screen that isn't listed in `controllers.json` is refused with `NO_ADAPTER`.

## Install (Windows PC or Raspberry Pi)

Requirements: Node.js 20 or newer, and network access to the CampusConnect server.

```powershell
cd gateway-agent
npm install --omit=dev
copy .env.example .env                       # Linux: cp .env.example .env
copy controllers.example.json controllers.json
```

1. In CampusConnect, sign in as Super Admin. Go to **Monitoring → Register gateway** (the gateway then also appears on **LED Operations**). Copy the **gateway id** and the **key**: the key is shown **once**, and only a hash is stored.
2. Put them in `.env`: `GATEWAY_SERVER_URL`, `GATEWAY_ID`, `GATEWAY_API_KEY`.
3. In `controllers.json`, replace `000000000000000000000000` with the id of the LED screen (Screens → open the screen; it's the last part of the address bar). Keep `"adapter": "mock"` until a real adapter exists.
4. In CampusConnect, set that screen to **Integration mode: hardware** and assign this gateway.
5. Check the configuration: `npm run check`. It prints no secrets.
6. Start the agent: `npm start`. Open the simulator preview at **http://127.0.0.1:8787** on the same machine.

Run it as a service:
* **Raspberry Pi / Linux (systemd):** create `/etc/systemd/system/campusconnect-gateway.service` with `WorkingDirectory=/opt/campusconnect/gateway-agent`, `ExecStart=/usr/bin/node src/index.js`, `Restart=always`, `User=campusgw`. Then run `sudo systemctl enable --now campusconnect-gateway`.
* **Windows:** use Task Scheduler. Create a task "At startup" that runs `node src/index.js` in the gateway-agent folder, and set it to restart on failure.

## Security
* The key and any controller secrets are read from `.env` only. Never put them in `controllers.json`: use `settings.secretEnv: "CONTROLLER_SECRET_…"`. The logger redacts keys, tokens and passwords.
* Use `https://` for `GATEWAY_SERVER_URL`. `GATEWAY_ALLOW_INSECURE=true` is for a trusted LAN test only. TLS certificates are always verified. For a campus CA, use `GATEWAY_TLS_CA_FILE`.
* If the key leaks: **Rotate key** in CampusConnect. Old sessions are cut off at once.
* The simulator preview listens on **127.0.0.1 only**, is read-only, and shows no secrets.
* The agent never scans the network and never contacts a controller except through an installed adapter.

## Simulator demonstration
1. `MOCK_CONTROLLER_MODE=ok`, then `npm start`. Publish an approved announcement to the screen in CampusConnect. The preview draws it as a scrolling dot-matrix board marked **SIMULATED**, and LED Operations shows *Controller accepted (simulated)*.
2. `MOCK_CONTROLLER_MODE=flaky`: the first attempt fails and the retry succeeds (visible in the preview's event list).
3. `MOCK_CONTROLLER_MODE=offline`: the job fails after the attempt limit with `CONTROLLER_UNREACHABLE`, and the operator can retry it from the dashboard.
4. `MOCK_CONTROLLER_MODE=reject`: fails at once with `CONTROLLER_REJECTED`.
5. Stop the agent while a job is in progress: CampusConnect marks it **Unknown**. Start it again: the gateway shows online and new jobs flow.

## Tests
`npm test` runs 28 tests: configuration, formatting, the offline queue, the mock adapter, log redaction, and a full run against a fake backend (authentication, delivery, duplicates, retries, network loss, restart recovery, connection test).

## Adding a real controller later
Read `src/adapters/VENDOR_ADAPTER_GUIDE.md`. It is only possible once the controller's manufacturer, model and a **documented** SDK or API are known.
