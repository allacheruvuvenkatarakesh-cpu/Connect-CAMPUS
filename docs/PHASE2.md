# Phase 2: Authentication and Role-Based Access Control

Phase 2 adds sign-in, sessions, user management and permission checks on the server, on top of the Phase 1 code. All Phase 1 features still work. Screens and the dashboard now require you to sign in.

## 1. What changed

### Backend: new files
| File | Purpose |
|---|---|
| `src/config/permissions.js` | Role → permission matrix, `hasPermission()`, `permissionsFor()` |
| `src/models/RefreshToken.js` | Hashed, rotating refresh tokens with reuse detection and a TTL index |
| `src/services/tokenService.js` | Sign/verify JWT access tokens; issue/rotate/revoke refresh tokens; cookie options |
| `src/services/auditService.js` | Audit-log writer that never throws |
| `src/middleware/authMiddleware.js` | `authenticate`: verifies the JWT and reloads the user from the DB on every request |
| `src/middleware/roleMiddleware.js` | `authorize(...roles)` and `requirePermission(...perms)`; denied attempts are audited |
| `src/middleware/rateLimiters.js` | Login brute-force limiter and sensitive-action limiter |
| `src/middleware/validate.js` | Strict body validation with zod (unknown fields are rejected) |
| `src/validation/authSchemas.js` | Login, profile, password and user schemas |
| `src/controllers/authController.js` | Login, refresh, logout, logout-all, profile, password change |
| `src/controllers/userController.js` | List, get, create, update, reset password, delete users |
| `src/routes/authRoutes.js`, `src/routes/userRoutes.js` | Route wiring with auth and permissions |
| `src/utils/passwordPolicy.js` | Password rules |
| `src/utils/serializeUser.js` | Allow-list of user fields that may leave the server |
| `scripts/migrate-phase2.js` | Database migration |
| `scripts/seedDemoUsers.js` | One demo account per role, for local testing only |
| `tests/auth.test.js`, `tests/rbac.test.js`, `tests/permissions.test.js`, `tests/helpers/testUtils.js` | Tests |

### Backend: updated files
`config/constants.js` (role `faculty` → `staff`, role labels), `config/env.js` (auth and cookie settings), `models/User.js` (`mustChangePassword`, hashing guard), `models/index.js`, `routes/index.js` (protection), `app.js` (cookie-parser, CORS headers), `scripts/seed.js` (password policy), `.env.example`, `package.json`, `tests/api.integration.test.js` and `tests/health.test.js`.

### Frontend: new files
`src/auth/tokenStore.js`, `AuthContext.js`, `AuthProvider.jsx`, `useAuth.js`, `permissions.js`; `src/components/auth/ProtectedRoute.jsx`; `src/components/ui/Form.jsx`, `Dialog.jsx`; `src/pages/LoginPage.jsx`, `ProfilePage.jsx`, `UsersPage.jsx`, `ForbiddenPage.jsx`.

### Frontend: updated files
`src/api/client.js` (auth header, single-flight token refresh, cookies), `src/api/endpoints.js`, `src/App.jsx` (public and protected routes), `src/main.jsx` (`AuthProvider`), `src/components/layout/AppLayout.jsx` (role-based sidebar and bottom nav, user chip, sign out).

## 2. Installation (Windows PowerShell)

```powershell
cd $HOME\Projects\smart-campus-led\backend
npm install                        # adds cookie-parser and zod

# Add the new settings to your existing .env (compare with .env.example):
#   JWT_SECRET (required, 32+ random chars), JWT_EXPIRES_IN, JWT_ISSUER, JWT_AUDIENCE,
#   REFRESH_TOKEN_TTL_DAYS, REFRESH_REUSE_GRACE_SECONDS, COOKIE_SECURE=false, COOKIE_SAMESITE=lax,
#   LOGIN_RATE_LIMIT, MAX_FAILED_LOGINS, LOCKOUT_MINUTES, SEED_DEMO_PASSWORD
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # paste as JWT_SECRET
code .env

npm run migrate:phase2             # database changes (safe to re-run)
npm run seed                       # Super Admin (skipped if it already exists)
npm run seed:demo-users            # principal / staff / operator / viewer / disabled demo accounts
npm test
npm run dev

# second terminal
cd $HOME\Projects\smart-campus-led\frontend
npm install
npm run dev                        # http://localhost:5173 → redirects to /login
```

> **Tip:** `verify-phase2.ps1` makes a few deliberately failed logins, and failed logins count toward the per-IP limit (10 per 15 minutes by default). If you run it many times in a row, set `LOGIN_RATE_LIMIT=50` in your **development** `.env`.

## 3. Database changes

| Collection | Change |
|---|---|
| `users` | Role value `faculty` renamed to `staff`. New field `mustChangePassword` (default `false`). `tokenVersion`, `failedLoginAttempts` and `lockUntil` are now actively used. Unique email index (deleted users excluded). |
| `refreshtokens` (**new**) | `tokenHash` (SHA-256, unique), `user`, `family`, `expiresAt` (**TTL index**: MongoDB deletes expired tokens automatically), `revokedAt`, `revokedReason`, `replacedByHash`, `createdByIp`, `userAgent`, timestamps. |
| `auditlogs` | New actions: `auth.login`, `auth.logout`, `auth.logout_all`, `auth.password_change`, `user.create`, `user.update`, `user.role_change`, `user.password_reset`, `user.delete`, `user.profile_update`, `access.denied`. |

`npm run migrate:phase2` applies all of this to an existing Phase 1 database.

## 4. How sessions work

```
login ──► access token (JWT, 15 min, in browser MEMORY only)
      └─► refresh token (random 384-bit string, httpOnly cookie, 7 days; only its SHA-256 is stored)

API call ── Bearer access token ──► authenticate()
            • verifies signature (HS256 only), issuer, audience, expiry
            • reloads user from MongoDB: isActive, role, tokenVersion (the role in the token is never trusted)
            • requirePermission() checks the matrix

401 TOKEN_EXPIRED ──► client calls POST /auth/refresh (cookie + X-Requested-With)
                      • the old refresh token is revoked and a new one issued (rotation)
                      • an old token used again → whole session family revoked (theft detection)
```

Sessions are revoked immediately when a user changes their password, an admin changes their role, email or active status, an admin resets their password, or they choose "Sign out of all devices". In each case `tokenVersion` is incremented and all refresh tokens are revoked.

## 5. Production cookie configuration

| Deployment | Settings | Why |
|---|---|---|
| Frontend and API on **different sites** (e.g. `campus-led.vercel.app` and `campus-led-api.onrender.com`) | `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none`, `CORS_ORIGINS=https://campus-led.vercel.app` | The cookie is sent on a cross-site request, which browsers allow only with `SameSite=None; Secure`. The CSRF risk this opens is closed by the CORS allow-list plus the required `X-Requested-With` header: a custom header forces a CORS preflight, which unknown origins fail. |
| **Same site** (e.g. `app.college.edu` and `api.college.edu`) | `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax` (or `strict`) | Stronger CSRF protection; no need for `none`. |
| Behind a reverse proxy (Render, Nginx) | Keep `app.set('trust proxy', 1)` (already set) | Rate limiting and audit logs see the real client IP; `secure` cookies work over TLS termination. |

Always in production:
- `httpOnly` (always on), so JavaScript and any XSS can never read the refresh token.
- `Path=/api/auth`, so the cookie isn't sent with ordinary API calls.
- `NODE_ENV=production` makes the server refuse to start if `COOKIE_SECURE` is false, `JWT_SECRET` is weak, or `SameSite=None` is used without `Secure`.
- Keep `JWT_SECRET` only in the hosting provider's environment variables. Rotating it signs everyone out, which is safe.
- Some mobile browsers (Safari ITP) limit third-party cookies even with `SameSite=None`. For the smoothest Android/iOS PWA experience, serve the API from a subdomain of the frontend's domain (for example `api.<your-domain>`) and use `SameSite=lax`.

## 6. Testing

```powershell
cd backend
npm test
```

| Test file | Covers |
|---|---|
| `auth.test.js` | Correct login; incorrect password; invalid email; unknown email; disabled user; account lockout; audit of logins; valid, missing, **expired**, forged, `alg:none` and wrong-audience tokens; role claim ignored; token rejected after disable; refresh rotation; CSRF header; multi-tab grace; refresh-token **reuse detection**; logout; logout-all; profile update and role-escalation attempt; password change (old token revoked, new password works); weak and wrong current password; forced password change |
| `rbac.test.js` | **Staff → admin endpoints** (403 + audited); role access to screens and dashboard; viewer restrictions; Super Admin user CRUD, duplicates, weak passwords, invalid roles, unknown fields; self-role-change, self-disable and self-delete blocked; role change revokes sessions; **disabled user login**; password reset; soft delete; **Principal approval permission** and **Operator publishing permission** checked through the real middleware |
| `permissions.test.js` | Permission matrix and password policy (pure unit tests) |
| `api.integration.test.js`, `health.test.js`, `models.test.js`, `scheduleOverlap.test.js` | All Phase 1 tests, updated for authentication |

### Expected result

```
# tests 125
# suites 23
# pass 125
# fail 0
```

Those totals are counted from the test files: 7 files, 23 `describe` blocks, 125 test cases including the generated role-by-action cases. The first run downloads an in-memory MongoDB (~100 MB). After that, the suite takes roughly 30–60 seconds. Most of that is bcrypt, which is deliberately slow.

### End-to-end against your running backend

```powershell
powershell -ExecutionPolicy Bypass -File .\verify-phase2.ps1
```

It asks for the Super Admin and demo passwords, then checks:
- login success and failures
- token handling
- Super Admin access
- every demo role's allowed and denied endpoints
- principal approve and operator publish permissions
- that a disabled user can't sign in

It ends with `ALL PHASE 2 CHECKS PASSED`.

### Manual UI checks (desktop and phone)

1. Open `http://localhost:5173`. You should be redirected to **Sign in**.
2. Wrong password: "Invalid email or password." Bad email: inline field error.
3. Sign in as **admin**. The sidebar shows Dashboard, Announcements, Screens, LED Simulator, Users and Profile.
4. **Users → Add user**: create a Staff user with a temporary password. The card shows "Password change pending".
5. Sign out and sign in as that new user. You are taken straight to **Profile**, which asks you to change the password. After changing it, the app opens normally.
6. Sign in as `viewer@college.local`: you only see Announcements and Profile. Opening `/screens` directly shows "You don't have access".
7. Sign in as `staff@college.local` and open `/users`: you get the 403 page. The API also refuses (check DevTools → Network: 403).
8. As admin, disable `staff@college.local` while that user is signed in elsewhere. Their next action signs them out with "Your account has been disabled".
9. Reload the page while signed in: you stay signed in, because the session is restored from the refresh cookie.
10. On a phone (`npm run dev -- --host`, open `http://<PC-IP>:5173`): sign in, use the bottom nav, sign out from the top bar.

## 7. Phase 2 checklist

- [ ] `npm install` (backend and frontend) succeeds
- [ ] `npm run migrate:phase2`, `npm run seed`, `npm run seed:demo-users` succeed
- [ ] `npm test` → all tests pass
- [ ] `verify-phase2.ps1` → `ALL PHASE 2 CHECKS PASSED`
- [ ] Manual UI checks 1–10 behave as described
- [ ] Phase 1 still works when signed in: dashboard, screens and simulator

**Next: Phase 3, Announcement CRUD.** Phase 3 will only start after you confirm Phase 2 passes.
