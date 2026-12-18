# Phase 7 — AI announcement assistant

Staff can now type or **speak** an instruction in English or Telugu, for example *"Tomorrow CSE second-year students have an internal examination."* The server's AI drafts a professional announcement in **English and Telugu**. The person then edits both versions, uses AI help to translate, improve or shorten the text, and saves a **draft** or submits it **for approval**. The Principal still approves it and an operator still publishes it. The AI never saves, approves or publishes anything by itself.

No new service was added. The AI runs inside the existing Node/Express backend and calls OpenAI over HTTPS with `fetch`. There is no Python/FastAPI service and no new npm runtime dependency.

---

## 1. How it fits together

```
Browser (React PWA)                         Backend (Express)                          Provider
──────────────────────────                  ─────────────────────────────              ─────────────
VoiceInput ── Web Speech API (en-IN/te-IN) ─┐
          └─ MediaRecorder ── POST /api/ai/transcribe ──► aiService.transcribeSpeech ─► OpenAI Whisper
AI editor  ── POST /api/ai/generate-announcement ─────► aiService.generateAnnouncement ─► OpenAI chat (JSON mode)
           ── /translate /improve-announcement /summarize ─► validated + sanitised + fact-checked
           ── /validate-announcement (rules, optional AI EN/TE comparison)
           ── POST/PUT /api/announcements  (draft, AI fields, aiReviewConfirmed)   ← Phase 3 rules
           ── POST /api/announcements/:id/submit           (review gate)           ← Phase 4 approval
```

* **`backend/src/services/ai/providers.js`** contains the provider layer. `OpenAIProvider` works with any OpenAI-compatible endpoint through `OPENAI_BASE_URL`. `MockProvider` is rule-based, every result is labelled **[MOCK]**, and it is for demos and tests only. `disabled` turns AI off. Timeouts, retries with backoff and error mapping all live in this file.
* **`backend/src/services/ai/aiPolicy.js`** (pure) contains the safety rules. It parses JSON strictly, applies the zod schemas, sanitises text, runs the fact guard, the expiry and department rules, the translation preservation and script checks, and the draft validation.
* **`backend/src/services/ai/prompts.js`** holds versioned prompts (`p7-2026-12-v1`). The user's text is passed as *data*, never as instructions.
* **`backend/src/services/ai/aiService.js`** runs the operations. It only returns text.
* **`backend/src/routes/aiRoutes.js`** applies authentication, the `ai:use` permission, per-user rate limits and strict body validation.

## 2. The safety rules

| Rule | How it is enforced |
|---|---|
| Never publish automatically | The AI routes do not touch announcements. Saving goes through the normal announcement API and creates a **draft**. Submitting goes through the normal submit route. Approval and publishing are unchanged. Tests check that generation creates nothing and that staff still cannot publish. |
| A person must review before submission | An AI-generated announcement cannot be submitted until someone confirms the review (`aiReviewConfirmed: true` → `humanVerifiedAt/By`). Any later change to title, description, LED text or a language version clears the confirmation. `generatedByAI` cannot be switched back to `false`. |
| Don't invent facts | The prompt forbids it, `missingInformation` asks the user questions instead, the fact guard flags times, dates, venues and numbers that are not in the instruction, and placeholders such as `[time]`, `TBD` and `XX` are blocked when validating. |
| Expiry only with enough information | `suggestedEndAt` is accepted only if the instruction says when (English or Telugu words). It must also be valid, in the future and within 366 days. Otherwise it stays **unset** and the editor marks End as required. |
| No AI emergencies | The AI cannot choose `emergency` as category or priority. Emergencies keep their own authorised workflow (Phase 6). |
| Preserve names, dates, numbers, technical terms | The prompt says so, and the checker compares protected tokens (codes such as CSE, numbers, dates, capitalised names) between source and translation. It also checks the target script. Anything wrong is shown as a warning beside that language. |
| Sanitise output | Markdown and HTML are stripped, control characters removed, lengths enforced and digits normalised. React renders the result as plain text and nothing generated is executed. |
| Keys are secret | `OPENAI_API_KEY` exists only in `backend/.env`. The status endpoint reports only whether AI is enabled. A provider auth error never echoes the key. |
| Abuse and cost control | Per-user limits per minute and per day, input size limits, and an audio size limit with format sniffing. Every AI call is audited without its text. |

## 3. Speech recognition — what is supported

| Browser / device | English (en-IN) | Telugu (te-IN) | How |
|---|---|---|---|
| Chrome / Edge — Windows, macOS, Android | ✅ | ✅ | Browser Web Speech API (the browser vendor's online service; needs internet) |
| Firefox (all) | via server | via server | No Web Speech API. Records audio and sends it to `/api/ai/transcribe` (OpenAI Whisper), **only if** the server has a key and `AI_TRANSCRIPTION_ENABLED=true` |
| Safari (macOS / iOS) | ⚠️ varies by version | ⚠️ often unavailable | Uses the browser recogniser if present; tick **"Use server recognition"** if Telugu fails |
| Any browser on `http://<LAN-IP>` | ❌ | ❌ | Browsers allow the microphone only on **https** or `http://localhost`. Phones on Wi-Fi need HTTPS (see "Phones" below). |

Things to know:
* Recognition quality for Telugu is lower than for English, especially for mixed Telugu-English speech and for code names like "CSE". The recognised text always lands in an **editable** box first.
* The mock provider's transcription returns fixed text marked "MOCK". It is not real speech recognition.
* Recording is capped at 60 seconds per take.

**Phones:** to use the microphone from a phone, serve the frontend over HTTPS. Use a reverse proxy with a certificate, or for a quick test `npx vite --host --https` with a self-signed certificate (accept the warning on the phone).

## 4. Database changes (Announcement model only)

Added fields: `originalText`, `generatedByAI`, `primaryLanguage` (`en`/`te`/`both`), `languageVersions.{en,te}.{title,description,text}`, and `aiGenerationMetadata` (provider, model, promptVersion, inputMode, inputLanguage, generatedAt, warnings, missingInformation, editedAfterGeneration, humanVerifiedAt, humanVerifiedBy).

All the new fields have defaults, so **no migration is needed**. Existing announcements read as `generatedByAI: false`. Status values, approval history, scheduling and display fields are unchanged.

"Target department" in the editor **selects that department's LED screens**. Screens are how announcements are targeted since Phase 3. The announcement's owning department is still the author's department, as in Phase 3.

## 5. Permissions

| Role | Use the AI assistant | Notes |
|---|---|---|
| Super Admin | ✅ | |
| Staff | ✅ | Same screen and department limits as the normal form |
| Principal | ❌ | Approves. Sees AI provenance (original text, both versions, review status) on the review page |
| LED Operator | ❌ | Publishes approved content only |
| Viewer | ❌ | |

All roles that already create emergency alerts or announcements keep the **browser** microphone on the normal announcement form. It doesn't use the AI service.

## 6. Setup (Windows PowerShell)

```powershell
cd backend
npm install            # no new packages, refreshes the lock file
copy .env.example .env # only if you have no .env yet; otherwise add the Phase 7 block from .env.example
notepad .env           # set OPENAI_API_KEY=sk-...   (or AI_PROVIDER=mock for a demo without a key)
npm run dev

cd ..\frontend
npm install
npm run dev            # http://localhost:5173
```

Environment variables (`backend/.env`):

| Variable | Default | Meaning |
|---|---|---|
| `AI_PROVIDER` | `openai` | `openai`, `mock` (demo/tests only) or `disabled` |
| `OPENAI_API_KEY` | *(empty)* | Server-side key. Empty → AI endpoints return 503 `AI_NOT_CONFIGURED`; manual work continues |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible endpoint |
| `OPENAI_MODEL` | `gpt-4o-mini` | Chat model used for generation, translation, improvement, review |
| `OPENAI_TRANSCRIBE_MODEL` | `whisper-1` | Server speech-to-text |
| `AI_TRANSCRIPTION_ENABLED` | `true` | Offer server transcription to browsers without speech recognition |
| `AI_TIMEOUT_MS` | `30000` | Per provider request |
| `AI_MAX_RETRIES` | `1` | Retries for timeouts, 5xx and unreadable answers |
| `AI_TEMPERATURE` | `0.2` | Low = more literal |
| `AI_MAX_INPUT_CHARS` | `2000` | Longest instruction |
| `AI_MAX_AUDIO_BYTES` | `10485760` | Largest recording |
| `AI_RATE_LIMIT_PER_MINUTE` / `_PER_DAY` | `10` / `200` | Per user |

## 7. Using it

1. Sign in as `staff@college.local`, then go to **AI Assistant** in the menu, or **Create with AI** on Announcements.
2. Choose the language you are typing or speaking. Press **Speak**, talk, then press Stop, or type. Edit the recognised text.
3. Press **Generate announcement**. Answer any *Missing information* questions by adding the facts to your text and pressing **Regenerate**, or by editing the draft.
4. Check the **English**, **తెలుగు** or **Side by side** tabs. Edit the title, description and LED message. Use **From English/From Telugu** to translate, **Improve** with a goal, or **Shorten into an LED message**.
5. Pick category, priority, *Show on screens in* (English, Telugu or both), department (selects its screens), screens, start and end. Watch the **LED preview**.
6. Optionally press **Run checks**, and tick *Also ask the AI to compare English and Telugu* if you want that.
7. **Save draft**, or tick the review confirmation and **Submit for approval**.
8. The Principal sees the AI details card (original instruction, both versions, review status) on the review page and approves or rejects as before.

## 8. Tests

See **[PHASE7_TEST_REPORT.md](PHASE7_TEST_REPORT.md)** for what was run and the results.

* `backend/tests/aiPolicy.test.js`: 18 pure tests (sanitising, JSON extraction, fact guard, expiry, department, translation checks, validation, audio sniffing).
* `backend/tests/aiProvider.test.js`: 20 tests against a **local fake OpenAI server** (request shape, retries, timeout, 401/429/5xx, refusals, invalid JSON, EN and TE generation, both translation directions, summary limits, EN and TE transcription, mock provider).
* `backend/tests/ai.test.js`: 17 HTTP integration tests (in-memory MongoDB, fake OpenAI). They cover permissions, generation without side effects, translation, saving drafts with AI fields, the review gate, edits clearing the review, submission to pending, staff still unable to publish, invalid responses, provider failures, wrong key, missing key, transcription and rate limiting.
* `frontend/src/ai/*.test.js`: 19 pure tests for speech-support decisions and the editor's composition and validation (`cd frontend; npm test`).
* `backend/scripts/verify-phase7-live.js` and `verify-phase7.ps1`: live checks against your running backend and MongoDB, with the real key or the mock provider.

## 9. Known limitations

* **Real OpenAI calls were not made during development.** The provider was tested against a local fake that follows the OpenAI request and response format. Run `verify-phase7.ps1` with your key to confirm real output.
* The database-backed tests (`ai.test.js` and the earlier phases' integration tests) could not run in the build environment, because the MongoDB download for `mongodb-memory-server` was blocked there. They run on your machine with `npm test`.
* Translation quality depends on the model. The checks catch dropped numbers, names and codes and the wrong script, but not subtle meaning changes. That is why the human review is mandatory.
* Browser speech recognition needs internet and sends audio to the browser vendor (Google for Chrome). Server transcription sends audio to OpenAI. Tell users before enabling it if your college has a policy on this.
* Telugu text on the **simulated** LED preview uses the device's fonts. Whether a physical controller can render Telugu depends on that controller, which is out of scope until the hardware adapters phase.
* The AI suggests an audience but it is not stored as a separate field. Targeting is by screens, as in Phase 3.
