# Security audit (Phase 11)

**Date:** 2026-12-18 · **Scope:** backend API, Socket.IO, frontend/PWA, gateway agent, deployment configuration.
**Method:** code review of every area below, `npm audit` on all three packages, ESLint (including `react/no-danger`), a type check, a browser E2E under the production Content-Security-Policy, and the existing security tests (RBAC, auth, push, ERP, gateway).
**Not done:** penetration testing against a deployed instance (nothing is deployed), and a review of the hosting accounts.

## 1. Summary

| Area | Result |
|---|---|
| Authentication | ✅ No change needed |
| Authorization / RBAC | ✅ No change needed |
| Password handling | ✅ |
| Input validation / NoSQL injection | ✅ |
| XSS | ✅ (production CSP added) |
| CSRF | ✅ |
| Rate limiting | ✅ (proxy hop count now configurable) |
| CORS | ✅ |
| Sensitive information in logs | **Fixed** |
| Error responses | **Improved** |
| API keys and secrets | ✅ |
| File uploads | ✅ |
| HTTP security configuration | **Added** for production |
| Database permissions | **Added** |
| Audit logging | ✅ |
| Dependencies | **Partly fixed**; 3 items accepted with mitigations (§3) |
| Crash handling | **Fixed** |

## 2. Findings by area

### Authentication
* Access tokens: JWT HS256 with the algorithm pinned (no `none`, no algorithm confusion), 15 minutes, issuer and audience checked, kept in memory in the browser.
* Refresh tokens: httpOnly cookie limited to `/api/auth`, rotated on every use, reuse detection revokes the family, stored hashed.
* Lockout after 5 failed logins for 15 minutes; failed-login rate limit per IP.
* `tokenVersion`: a password change or "sign out everywhere" invalidates every session, every socket and every push device.
* `JWT_SECRET` must be at least 32 characters, checked at start-up.
* **No self-registration** by design: administrators create accounts, and new accounts must change their password on first sign-in.

### Authorization and RBAC
* A single permission matrix (`config/permissions.js`) checked on the server for every route. Approval rights are special-cased (Principal, or a Super Admin only when another Super Admin authorised it). There is no self-approval.
* Visibility is enforced in queries (`visibilityFilter`): what a user cannot see returns 404, not 403.
* Students cannot see staff-only content, even by id. HODs can read but not approve.
* Every Socket.IO namespace authenticates (user token, or a gateway key compared in constant time, or a display key).
* Covered by the policy tests (exhaustive, all roles × statuses) and the RBAC integration tests.

### Password handling
* bcrypt with 12 rounds and a 72-byte limit.
* A policy for length and complexity.
* Hashes, reset tokens and lockout counters are excluded from every response by an explicit serializer.

### Input validation and NoSQL injection
* Strict Zod schemas on every body and query: unknown keys are refused.
* `sanitizeBody` strips `$` and dotted keys from all JSON.
* `strictQuery` is on, and ids are validated before queries.
* User text used in regular expressions is escaped. This was checked in all four places.
* **Accepted risk (§3):** Zod 3 advisory GHSA-mrhx-c7xc-m3w5 (memory use with oversized collections). It is mitigated because JSON bodies are limited to 1 MB and all arrays have `.max()`.

### XSS
* React escapes all output. ESLint `react/no-danger` reports no use of `dangerouslySetInnerHTML`.
* Text is sanitized on the server (control characters stripped).
* The gateway agent's local preview page escapes `<` in all inserted text and has its own CSP.
* **Added:** a production CSP in `frontend/nginx.conf` (`script-src 'self'`, no inline scripts, `object-src 'none'`, `frame-ancestors 'self'`). **Verified:** the 36-check browser E2E passes under this CSP with no violations logged.

### CSRF
* Cookie-authenticated routes (`/auth/refresh`, `/auth/logout`) require `X-Requested-With: XMLHttpRequest`. A cross-site form cannot set that header.
* Every other API call uses a Bearer token, which browsers never attach automatically.
* The CORS allow-list rejects foreign origins before any route runs.
* With the recommended same-origin deployment, the cookie is also `SameSite=Lax`.

### Rate limiting
* Global (300 requests per 15 min per IP), login (failed attempts), and per-user limits for AI, ERP, LED jobs, mobile, push devices, preferences and test pushes.
* **Fixed:** behind more than one proxy, `trust proxy 1` would have keyed limits on the proxy's IP. It is now configurable (`TRUST_PROXY`). The supplied Caddy configuration routes the API straight to the backend, so the hop count is 1.

### CORS
* An explicit origin list (`CORS_ORIGINS`) with credentials. `*` is refused in production at start-up.
* Socket.IO uses the same list.

### Sensitive information exposure
* **Fixed:** access logs contained full URLs, including signed media links (`?exp=&sig=`). Credential-like query values (`sig`, `token`, `key`, `exp`, `code`…) are now redacted in access and error logs (`observability/logging.js`, unit-tested).
* Bodies, cookies and Authorization headers are never logged.
* **Improved:** production 500 responses say "Something went wrong (reference <request id>)" with no stack or message, and the same id is in the server log.
* Secrets are never returned by the API: ERP credentials and push subscriptions are AES-256-GCM encrypted and `select:false`; gateway keys are stored hashed and shown once.
* **Checked:** the frontend build contains only `VITE_API_URL` and `VITE_SOCKET_URL`. A bundle scan finds no keys (only the *names* `ERP_ENCRYPTION_KEY` in help text). CI repeats this scan on every build.

### API keys
* OpenAI, ERP and VAPID private keys and the encryption keys are environment variables only. Start-up checks their format.
* `.env*` files are excluded by `.gitignore` and `.dockerignore`. Only `*.example` files are in the repository, and they contain no real values.
* The gateway agent's logger redacts gateway keys and bearer tokens.

### File uploads
* The type is detected from the file's own bytes (magic bytes), not its name or MIME header.
* Size limits: images 10 MB, videos 50 MB.
* Files are served only through short-lived signed URLs, or when on an active display.
* Files are stored outside the web root with generated names.
* Nginx limits request bodies to 60 MB.

### HTTP security configuration
* Helmet on the API (HSTS, nosniff, frame and referrer policy); `x-powered-by` removed.
* **Added:**
  * The Nginx security headers and CSP.
  * HSTS from Caddy, with automatic TLS.
  * `server_tokens off`.
  * Service-worker files served `no-cache`, so phones receive security fixes.
  * Gzip/zstd compression.

### Database access permissions
* **Added:** the Docker deployment creates a dedicated application user with `readWrite` on its own database only (`deploy/mongo-init`). The root user is used only for backups.
* MongoDB is not published on any host port.
* For Atlas, the guide uses a database user restricted to the one database, plus an IP access list.

### Audit logging
* Logins (success and failure), user changes, approvals, publishing, emergency actions, ERP configuration and syncs, gateway keys and tests, hardware edits, push devices and preferences are all recorded with actor, role, IP and request outcome.
* The audit log cannot be edited through the API.

### Crash handling
* **Fixed:** an uncaught exception now logs, shuts down gracefully and exits, so the process manager restarts a clean instance instead of continuing in an unknown state.

## 3. Dependency audit (`npm audit`, 2026-12-18)

| Package | Advisory | Severity | Action |
|---|---|---|---|
| `mongodb` 6.20 (via Mongoose 8) | GHSA-77w5-j825-v4qm: a timeout can expose another request's reply | critical | **Fixed**: forced driver 6.22.0 with `overrides` (same major version, compatible with Mongoose 8) |
| `mongodb` < 7.8 | GHSA-qmhq-mh7j-xr7c: SRV records not restricted to the expected domain | critical | **Accepted with mitigation.** The fix needs driver 7.8, which means **Mongoose 9**: a major upgrade that cannot be verified here, because the database test suite cannot run in this environment. Mitigation: use a standard `mongodb://` connection string (Atlas offers one), not `mongodb+srv://`. The server warns at start-up in production if SRV is used. **Planned:** upgrade to Mongoose 9 once the full suite runs (CI). |
| `mongodb` < 7.9 | GHSA-c5cf-gf4q-92vj: OIDC environment confusion | high | **Not applicable**: OIDC authentication is not used (username/password or X.509 only). Fixed by the same Mongoose 9 upgrade. |
| `zod` < 4.6.6 | GHSA-mrhx-c7xc-m3w5: memory exhaustion with oversized constrained collections | high | **Accepted with mitigation**: 1 MB body limit, `.max()` on every array, strict query schemas. A Zod 4 migration touches every schema and is planned together with Mongoose 9. |
| `mongodb-memory-server` | bundles an older driver | critical (dev only) | **Not exploitable**: test-only, starts a local throw-away database. Not in production images (`npm ci --omit=dev`). |
| `nodemon`, `minimatch`, `glob`, `workbox-build`, `vite-plugin-pwa` | ReDoS / glob traversal | moderate (dev / build time) | **Not exploitable**: they only run on developer and CI machines with the project's own patterns, never on user input. Not in production images. |
| gateway agent | — | none | 0 vulnerabilities |

CI runs `npm audit --omit=dev` on every build and shows the results.

## 4. Remaining recommendations
1. Upgrade to **Mongoose 9 and Zod 4** in a dedicated change once CI runs the full database suite (fixes the three accepted advisories).
2. Before going live, run a vulnerability scan against the deployed site, for example OWASP ZAP baseline.
3. Store production secrets in the host's secret store (Render environment, or a `.env.production` with `chmod 600` and an off-server encrypted copy). Rotate `JWT_SECRET` if it is ever exposed (this signs everyone out).
4. Enable MFA on GitHub, the hosting, Atlas and DNS accounts.
