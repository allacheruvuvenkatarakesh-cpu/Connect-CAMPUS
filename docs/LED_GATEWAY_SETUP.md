# LED gateway setup

> **Status:** the college's physical scrolling LED board is **not connected**. Its controller model and a documented interface are unknown, so the gateway runs the **MOCK (simulated) adapter** only. Every result it reports is labelled simulated. What is needed to connect the real board: [PHASE9_HARDWARE_INFO_NEEDED.md](PHASE9_HARDWARE_INFO_NEEDED.md).

## What the gateway does
A small Node.js program on a PC or Raspberry Pi **inside the college network**. It connects **outbound** to the server (`wss://<DOMAIN>/socket.io/`), so the router needs no open ports. It:
1. receives approved messages;
2. formats them;
3. queues them on disk (surviving outages and restarts);
4. passes them to a controller adapter, with retries;
5. reports honest delivery states back to the server.

## Install (Windows, Linux or Raspberry Pi OS; Node.js 20+)
```bash
# 1. Web app (Super Admin): Monitoring → Register gateway → copy the id and the key (shown once)
cd gateway-agent
npm install --omit=dev
cp .env.example .env                       # Windows: copy
cp controllers.example.json controllers.json
#    .env:  GATEWAY_SERVER_URL=https://<DOMAIN>   GATEWAY_ID=<id>   GATEWAY_API_KEY=<key>
#    controllers.json: map each hardware-mode screen id to the "mock" adapter (see README)
npm run check                              # validates the configuration (prints it with secrets hidden)
npm start
```
In the web app, set the screen to **hardware** mode with this gateway (Screens → edit). **LED Operations** then shows the gateway *Connected · SIMULATED*; press **Test connection**. The local simulator preview is at `http://127.0.0.1:8787` on the gateway machine.

**Run as a service:**
* Linux: a systemd unit (example in `gateway-agent/README.md`).
* Windows: Task Scheduler, "At startup", running `node src\index.js` in the folder.
* Docker on the gateway machine: `docker compose --profile gateway up -d gateway-agent`.

## Network checklist
* Outbound HTTPS 443 from the gateway to the server must be allowed (the proxy/firewall must allow WebSockets).
* Use `https://`. `GATEWAY_ALLOW_INSECURE=true` is only for `http://localhost` testing.
* A college TLS-inspection proxy needs its CA in `GATEWAY_TLS_CA_FILE`.
* No network scanning and no access to the controller are done by the agent. Real controller communication will be added as a vendor adapter **only after a documented interface is available**.

## Monitoring
LED Operations (web/mobile) shows the gateway status, last heartbeat, queue depth and failed jobs with retry. `/api/system/status` raises `GATEWAY_OFFLINE` for a real gateway that is offline. The agent's log is in its data folder; keys and tokens are redacted.

## Troubleshooting
| Symptom | Fix |
|---|---|
| `GATEWAY_AUTH_FAILED` / not connecting | Re-copy the key, or rotate it in Monitoring and update `.env` |
| Connects then drops every minute | The proxy blocks WebSocket upgrades; allow them or use another network |
| Jobs "Unknown" | The gateway disconnected before reporting; they are redelivered when it reconnects, or retry them manually |
| `NO_ADAPTER` | The screen id is missing in `controllers.json` |
