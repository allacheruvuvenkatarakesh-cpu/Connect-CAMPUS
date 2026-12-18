# Troubleshooting

## Start-up and connectivity
| Symptom | Cause / fix |
|---|---|
| Backend exits: "Invalid environment configuration" | The listed variable is wrong. Typical: `JWT_SECRET` too short, `CORS_ORIGINS=*` in production, `COOKIE_SAMESITE=none` without `COOKIE_SECURE=true`, a push key missing or malformed |
| `/api/health/ready` returns 503, pages say "Database unavailable" | MongoDB is not reachable: check `MONGODB_URI`, Atlas network access, or `docker compose ps mongo` |
| `npm test` in backend: "DownloadError … fastdl.mongodb.org" | The test database binary cannot be downloaded: allow that host or run tests where internet is available (CI does) |
| Browser: "Cannot reach the server" | Backend not running, wrong `VITE_API_URL`, or CORS: the site origin must be in `CORS_ORIGINS` exactly |
| Signed out after every refresh | Cookie not stored: HTTPS sites need `COOKIE_SECURE=true`; cross-site (Vercel + Render) needs `COOKIE_SAMESITE=none`, or better, the same site via custom domains |
| "Too many requests" for everyone | `TRUST_PROXY` too low behind several proxies: every user appears as the proxy's IP |
| Live updates do not arrive | WebSocket upgrade blocked by a proxy: allow `/socket.io/` upgrades (the supplied Nginx/Caddy configs do) |
| Error page shows "reference …" | Search the backend log for that request id |

## Mobile app and push
| Symptom | Fix |
|---|---|
| No "Install app" option | The site must be HTTPS (or `localhost`); open `/m` in Chrome, not in an in-app browser |
| "Push notifications are not set up on the server" | Set `VAPID_*` and `PUSH_ENCRYPTION_KEY`, `PUSH_PROVIDER=webpush`; restart |
| Turned on but nothing arrives | Android notification permission for Chrome; battery optimisation; check Alerts → "Sent to n device(s)"; `system/status` → `push.last24h` |
| Notifications stopped after changing password | Expected: sessions were revoked. Open the app and sign in; the phone registers again |
| Old app version on phones | Service worker files must not be cached by a proxy/CDN (`sw.js`, `manifest.webmanifest` no-cache); reopen the app twice |
| Telugu letters look broken | Fixed by the bundled Noto Sans Telugu font; if a proxy strips `/assets/*.woff2`, allow them |

## LED and displays
| Symptom | Fix |
|---|---|
| Display page blank | It shows only approved, published content for that screen and window; check the screen slug and the display key |
| Delivery "Simulated" | Correct: no physical board is connected (Phase 9) |
| Gateway problems | [LED_GATEWAY_SETUP.md](LED_GATEWAY_SETUP.md) |

## AI and ERP
| Symptom | Fix |
|---|---|
| AI says "not configured" | `OPENAI_API_KEY` empty; set it or `AI_PROVIDER=mock` (development) |
| AI rate limited | Per-user limits `AI_RATE_LIMIT_PER_MINUTE/_PER_DAY` |
| ERP "host not allowed" | Add the ERP host to `ERP_ALLOWED_HOSTS` |
| ERP credentials field disabled | Set `ERP_ENCRYPTION_KEY` (or use `ERP_CRED_*` variables) |

## Docker
| Symptom | Fix |
|---|---|
| `mongo` unhealthy on first start | It initialises for up to 30 s; check `docker compose logs mongo`; the init script needs `MONGO_APP_PASSWORD` |
| Changed Mongo passwords have no effect | Init runs only on an empty volume; change the user's password with `mongosh` or recreate the volume (after a backup) |
| Caddy cannot get a certificate | DNS for `DOMAIN` must point to the server, ports 80/443 open |
