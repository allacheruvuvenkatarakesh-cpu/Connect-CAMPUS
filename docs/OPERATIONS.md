# Operations: monitoring, logging, backup, rollback and incidents

## 1. Monitoring

| What | How | Alert when |
|---|---|---|
| API alive | `GET /api/health/live` (Docker health check every 30 s) | non-200 |
| Ready to serve (database connected) | `GET /api/health/ready` (Compose and Render health check) | 503 for more than 2 minutes |
| Overall status, version, scheduler | `GET /api/health` → `status`, `database`, `scheduler`, `version` | `status` ≠ `ok` or `scheduler` ≠ `running` |
| Background jobs, push failures, gateways, LED deliveries | `GET /api/system/status` (Super Admin or Principal token) → `alerts[]` | any `critical`; a `warning` repeated over 1 hour |
| Gateway health | Web: LED Operations and Monitoring pages; `system/status` → `GATEWAY_OFFLINE` | a real (non-simulated) gateway offline |
| Notification failures | `system/status` → `push.last24h`; `PUSH_FAILURES` alert; per user: Alerts screen shows "Sent to n device(s)" | failed + partial ≥ 10% of sent |
| Errors | Logs with `level: "error"` (JSON format) | any 5xx burst |

**External uptime check:** point a monitor (UptimeRobot, Better Stack, Healthchecks.io or the college's Zabbix) at `https://<DOMAIN>/api/health/ready` every minute. For `system/status`, use a dedicated read-only monitoring account with the Principal role or an admin token.

## 2. Logging
* Backend writes to stdout/stderr. `LOG_FORMAT=json` (the production default) gives one JSON object per line: `time`, `level`, `id` (request id), `method`, `url` (credentials redacted), `status`, `ms` and `user`.
* Every response carries `X-Request-Id`. A 500 error shows the user "reference <id>"; search the logs for that id.
* Never logged: request bodies, cookies, Authorization headers, passwords, API keys or push subscriptions.
* Reading logs:
  * Docker: `docker compose --env-file .env.production logs -f backend`
  * Render: the Logs tab.
* Retention: configure Docker log rotation in `/etc/docker/daemon.json`:
  ```json
  { "log-driver": "json-file", "log-opts": { "max-size": "20m", "max-file": "5" } }
  ```
  Then `sudo systemctl restart docker`.
* Audit trail (who did what): the `auditlogs` collection, visible to Super Admin and Principal in the app. It is never deleted automatically.

## 3. Backup and recovery
* **Docker:** `./deploy/scripts/backup.sh [days]` dumps MongoDB (`mongodump --archive --gzip`) and the uploads volume. It checks both archives and keeps 14 days by default. Run it daily from cron (see [DEPLOYMENT.md](DEPLOYMENT.md) A4) and copy `backups/` to another machine or to cloud storage.
* **Atlas:** enable Cloud Backup (M10+), daily with point-in-time recovery. Uploads on Render: back up the disk with the Render disk snapshot feature, or `rsync` it periodically.
* **Keys are part of the backup.** Keep an encrypted copy of `.env.production` (or the Render environment) offline. Without `ERP_ENCRYPTION_KEY` and `PUSH_ENCRYPTION_KEY`, the encrypted ERP credentials and push subscriptions cannot be read.
* **Restore:**
  ```bash
  ./deploy/scripts/restore.sh backups/mongo-<stamp>.archive.gz backups/uploads-<stamp>.tar.gz
  ```
  It asks you to type RESTORE, stops the backend, runs `mongorestore --drop`, restores uploads and starts the backend.
* **Test a restore every month** on a separate machine. Targets: RPO 24 h (daily backup), RTO 1 h.

## 4. Deployment rollback
1. Find the last good version: `git tag --sort=-creatordate | head`, or the image tags in GHCR.
2. `git checkout v<previous>`, then `docker compose --env-file .env.production --profile https up -d --build`.
3. If the database schema or data were changed by the bad release (rare: there are no destructive migrations), restore the backup taken just before the deployment (`deploy.yml` and A5 always take one first).
4. Check `/api/health/ready` and `/api/system/status`, and sign in.
5. Render: Deploys → pick the previous deploy → "Rollback". Vercel: Deployments → previous → "Promote to Production".

## 5. Incident response
1. **Detect:** a monitor alert, a user report (ask for the "reference" id) or a `system/status` alert.
2. **Assess** (5 minutes):
   * `GET /api/health`.
   * `docker compose ps`.
   * The last 200 log lines: `docker compose logs --tail 200 backend`.
   * Database: `docker compose exec mongo mongosh --quiet --eval 'db.adminCommand("ping")'`.
3. **Communicate:** tell the Principal / IT head what is affected (announcements, displays, push, emergency alerts).
4. **Emergency fallback:** if the system is down during an emergency, use the college's **non-digital procedures** (PA system, staff). The LED displays keep showing their last content, but **do not rely on the platform for life-safety alerts during an outage**.
5. **Mitigate:**
   * Restart the service: `docker compose restart backend`.
   * Roll back (§4).
   * Turn off a failing integration:
     * AI: clear `OPENAI_API_KEY`.
     * ERP: pause the connection in the ERP page.
     * Push: `PUSH_PROVIDER=disabled`.
     * Then restart.
6. **Security incident** (suspected breach or leaked key):
   * Rotate the affected secret. For `JWT_SECRET`, all users are signed out.
   * For a leaked gateway key, rotate it in Monitoring.
   * For a leaked VAPID key, generate new keys; phones must re-enable push.
   * For a compromised account, disable it and use "sign out everywhere".
   * Review `auditlogs` for the affected period. Preserve logs and backups.
   * Follow the college's data-protection obligations (India: DPDP Act 2023 breach reporting).
7. **Review** within a week: what happened, why, what changes (test, alert, documentation).
