# Environment variables

The complete annotated lists are the example files:
* backend: `backend/.env.example`
* frontend: `frontend/.env.example`
* gateway: `gateway-agent/.env.example`
* Docker production: `.env.production.example`

**Never commit** a real `.env`; `.gitignore` excludes them.

## Environments

| | Development | Test (automated) | Production |
|---|---|---|---|
| `NODE_ENV` | `development` | `test` (set automatically by `node --test`) | `production` |
| Database | local MongoDB | in-memory MongoDB per test file | Docker MongoDB or Atlas |
| Cookies | `COOKIE_SECURE=false`, `lax` | — | `COOKIE_SECURE=true`; `lax` same-origin / `none` cross-site |
| CORS | `http://localhost:5173` | — | your HTTPS origin(s) only |
| AI | `mock` or a key | fake server | `openai` + key, or off |
| Push | `log` or `webpush` | `log` + local fake push service | `webpush` |
| Logs | `dev` | off | `json` |
| Start-up checks | relaxed | relaxed | strict: refuses weak `JWT_SECRET`, `*` CORS, insecure cookies, `log` push provider, invalid keys |

## Backend: required in production
| Variable | Purpose |
|---|---|
| `MONGODB_URI` | database connection (see [DATABASE.md](DATABASE.md)) |
| `JWT_SECRET` | ≥ 32 random characters (`openssl rand -hex 32`) |
| `CORS_ORIGINS` | comma-separated site origins |
| `COOKIE_SECURE`, `COOKIE_SAMESITE` | `true`, `lax`/`none` |

## Backend: by feature
| Feature | Variables |
|---|---|
| Server | `PORT` (5000), `TRUST_PROXY` (1), `LOG_FORMAT` (dev/combined/json), `API_RATE_LIMIT` (300 / 15 min), `COLLEGE_TIMEZONE` (Asia/Kolkata), `UPLOAD_DIR`, `MEDIA_URL_TTL_SECONDS`, `MONGODB_MAX_POOL_SIZE` |
| Auth | `JWT_EXPIRES_IN` (15m), `JWT_ISSUER`, `JWT_AUDIENCE`, `REFRESH_TOKEN_TTL_DAYS` (7), `REFRESH_REUSE_GRACE_SECONDS`, `COOKIE_DOMAIN`, `LOGIN_RATE_LIMIT`, `MAX_FAILED_LOGINS` (5), `LOCKOUT_MINUTES` (15) |
| Student sign-up | `SIGNUP_ENABLED` (false), `SIGNUP_ALLOWED_DOMAINS` (college email domains, exact match), `SIGNUP_RATE_LIMIT_PER_HOUR` (10 per IP) |
| Seeding | `SEED_COLLEGE_NAME`, `SEED_SUPERADMIN_NAME`, `SEED_SUPERADMIN_EMAIL`, `SEED_SUPERADMIN_PASSWORD`, `SEED_DEMO_PASSWORD` (development only) |
| Displays / gateways / LED | `SCREEN_HEARTBEAT_TIMEOUT_SECONDS`, `DISPLAY_ACK_TIMEOUT_MS`, `GATEWAY_ACK_TIMEOUT_MS`, `DELIVERY_RETRY_LIMIT`, `DELIVERY_RETRY_DELAY_MS`, `LED_MAX_RETRIES`, `LED_DUPLICATE_WINDOW_MINUTES`, `LED_RATE_LIMIT_PER_MINUTE` |
| Worker / jobs | `SCHEDULER_ENABLED` (must be on in production), `SCHEDULER_POLL_MS`, `SCHEDULER_LEASE_MS`, `SCHEDULER_PLAN_INTERVAL_MS`, `JOB_MAX_ATTEMPTS`, `JOB_RETRY_BASE_MS` |
| Emergency | `EMERGENCY_SELF_APPROVAL` (never/critical/all), `EMERGENCY_MAX_HOURS` |
| AI (Phase 7) | `AI_PROVIDER` (openai/mock), `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `OPENAI_BASE_URL`, `AI_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_TEMPERATURE`, `AI_MAX_INPUT_CHARS`, `AI_MAX_AUDIO_BYTES`, `AI_TRANSCRIPTION_ENABLED`, `AI_RATE_LIMIT_PER_MINUTE`, `AI_RATE_LIMIT_PER_DAY` |
| ERP (Phase 8) | `ERP_ENCRYPTION_KEY`, `ERP_ALLOWED_HOSTS`, `ERP_ALLOW_HTTP`, `ERP_TIMEOUT_MS`, `ERP_MAX_RETRIES`, `ERP_MAX_RESPONSE_BYTES`, `ERP_MAX_RECORDS_PER_ENDPOINT`, `ERP_MIN_SYNC_INTERVAL_MINUTES`, `ERP_SYNC_ENABLED`, `ERP_RATE_LIMIT_PER_MINUTE`, `ERP_CRED_*` |
| Push (Phase 10) | `PUSH_PROVIDER`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_ENCRYPTION_KEY`, `PUSH_ALLOWED_HOSTS`, `PUSH_ALLOW_INSECURE_ENDPOINTS`, `PUSH_TTL_SECONDS`, `PUSH_EMERGENCY_TTL_SECONDS`, `PUSH_TIMEOUT_MS`, `PUSH_CONCURRENCY`, `PUSH_MAX_CONSECUTIVE_FAILURES`, `PUSH_DEVICE_RATE_LIMIT_PER_HOUR`, `MOBILE_RATE_LIMIT_PER_MINUTE` |

**Secrets** (keep in a secret store; never in frontend variables or logs): `JWT_SECRET`, `MONGODB_URI` (contains a password), `OPENAI_API_KEY`, `ERP_ENCRYPTION_KEY`, `ERP_CRED_*`, `VAPID_PRIVATE_KEY`, `PUSH_ENCRYPTION_KEY`, `SEED_*_PASSWORD`, `MONGO_*_PASSWORD`.

## Frontend (public: compiled into the JavaScript)
| Variable | Value |
|---|---|
| `VITE_API_URL` | empty when same origin (Docker, development); `https://<api>/api` for Vercel + Render |
| `VITE_SOCKET_URL` | empty, or the API origin when it differs |

## Gateway agent
`GATEWAY_SERVER_URL`, `GATEWAY_ID`, `GATEWAY_API_KEY` (secret), `GATEWAY_ALLOW_INSECURE`, `GATEWAY_TLS_CA_FILE`, `GATEWAY_CONTROLLERS_FILE`, `GATEWAY_DATA_DIR`, `GATEWAY_HEARTBEAT_SECONDS`, `GATEWAY_MAX_ATTEMPTS`, `GATEWAY_RETRY_BASE_MS`, `GATEWAY_RETRY_MAX_MS`, `GATEWAY_QUEUE_LIMIT`, `GATEWAY_PREVIEW_PORT`, `GATEWAY_LOG_LEVEL`, `MOCK_CONTROLLER_MODE`, `CONTROLLER_SECRET_*` (see `gateway-agent/README.md`).

## Docker Compose only
`DOMAIN`, `ACME_EMAIL`, `HTTP_PORT`, `MONGO_DB`, `MONGO_ROOT_USERNAME`, `MONGO_ROOT_PASSWORD`, `MONGO_APP_USERNAME`, `MONGO_APP_PASSWORD`, `MONGO_CACHE_GB`, `IMAGE_PREFIX`, `IMAGE_TAG`.
