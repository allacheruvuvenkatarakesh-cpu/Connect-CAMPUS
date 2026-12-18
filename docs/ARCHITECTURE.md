# Architecture

## Components

```
                        ┌───────────────── Internet (HTTPS) ─────────────────┐
 Phones / PCs (browser, │                                                     │
 installed PWA /m) ─────┤  Caddy (TLS) ──► frontend: Nginx (static React PWA) │
 Campus display pages   │        └──/api, /socket.io──► backend (Node.js)    │
 /display/<slug> ───────┤                                   │                 │
                        └───────────────────────────────────┼─────────────────┘
                                                            │
       backend (Express 5 + Socket.IO + background worker)  │
        ├─ REST API /api/*  (auth, users, announcements, approvals, screens, display,
        │                    schedules, emergency, ai, erp, led, gateways, mobile, notifications,
        │                    system, health)
        ├─ Socket.IO "/"        users: live notifications, approvals, emergency alerts
        │            "/display" display pages (simulated screens)
        │            "/gateway" LED gateway agents (API key)
        ├─ Worker: persistent job queue in MongoDB (schedules, emergency expiry, delivery retries,
        │          ERP syncs, push broadcasts and delivery)
        └─ MongoDB 7 (data, job queue, audit log) + uploads volume (images/videos)

 Outbound from backend: OpenAI (AI assistant, optional) · college ERP REST API (optional, not
 connected yet) · push services: Firebase Cloud Messaging (Android Chrome), Mozilla, Apple

 College LAN: gateway agent (PC / Raspberry Pi) ──wss──► backend "/gateway"
              gateway agent ──► LED controller   (MOCK adapter only; physical board not connected)
```

| Part | Technology | Folder |
|---|---|---|
| Backend API, realtime, worker | Node.js 22, Express 5, Socket.IO 4, Mongoose 8, Zod 3 | `backend/` |
| Web app + mobile PWA | React 19, React Router 7, Vite 6, Tailwind 4, vite-plugin-pwa (Workbox) | `frontend/` |
| LED gateway agent | Node.js 20+, socket.io-client; adapter interface + MOCK adapter | `gateway-agent/` |
| Database | MongoDB 7 (self-hosted in Docker or Atlas) | — |
| Deployment | Docker, Docker Compose, Caddy, Nginx, GitHub Actions; Vercel/Render alternative | `docker-compose.yml`, `deploy/`, `.github/` |

## Main flows

**Announcement lifecycle**
1. Staff/HOD drafts an announcement, optionally with AI help (Phase 7) or from ERP data (Phase 8).
2. Staff/HOD submits it. The Principal (or an authorised Super Admin) approves or rejects it; there is no self-approval.
3. The LED operator publishes it to screens, and the delivery states advance only on evidence: queued → gateway received → controller accepted → display confirmed / failed / unknown.
4. When the announcement is published, its audience is notified in the app and by push (Phase 10).

**Emergency alerts:** create → authorise → publish to screens with priority → every user gets an urgent push → automatic expiry.

**Scheduling:** schedules create occurrences, and the worker activates and expires them; this survives restarts.

**Security model:**
* JWT access token held in memory, plus an httpOnly rotating refresh cookie.
* A permission matrix checked on every request.
* Visibility filters in queries.
* Audit log of sensitive actions.
* Secrets encrypted at rest (ERP credentials, push subscriptions) and environment-only keys.

## Decisions
* **A MongoDB job queue instead of Redis/BullMQ:** one fewer service to run, secure and back up (Phase 6).
* **A PWA instead of a native app:** one codebase; installable on Android; Web Push through FCM (Phase 10).
* **Simulation is explicit:** simulated screens, the MOCK gateway adapter, the mock ERP and the mock AI are always labelled, and never reported as physical delivery.

Detailed per-phase design: `docs/PHASE2.md` … `docs/PHASE10.md`. API: [API.md](API.md). Data: [DATABASE.md](DATABASE.md).
