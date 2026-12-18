# Phase 7 — Test report

**Date:** 2026-12-18  **Build:** backend 0.7.0, frontend 0.7.0

## Summary

| Suite | Where it ran | Result |
|---|---|---|
| Backend pure + model tests (all phases, incl. 38 new AI tests) | build environment | **207 / 207 passed** |
| Frontend pure tests (19 new: speech + editor model) | build environment | **19 / 19 passed** |
| Backend database integration tests (all phases, incl. 17 new in `ai.test.js`) | **not run here**, because the MongoDB binary download (fastdl.mongodb.org) was blocked | run `cd backend; npm test` on your PC |
| Mutation check of AI safety guards (12 deliberate bugs) | build environment | every mutation was caught by the tests |
| Frontend production build (`vite build`) | build environment | passed; main bundle ≈ 427 KB, AI editor loads on demand |
| Static check for undefined/unused identifiers (TypeScript checker over JSX) | build environment | no errors in changed files |
| Server-side render smoke test of `AiInfoCard`, `AiBadge`, `VoiceInput` | build environment | rendered; VoiceInput shows the "unsupported" message when there is no browser |
| App boot with AI routes (no DB) | build environment | routes mounted; answer 503 "Database is not connected" as designed |
| Real OpenAI API calls | **not run here** (no key) | run `verify-phase7.ps1` with your key |
| Real microphone (Chrome/Edge/Firefox, EN/TE) | **not run here** (no browser or microphone) | manual steps below |

## Required test cases

| # | Requirement | Automated coverage | Status |
|---|---|---|---|
| 1 | English voice input | `speech.test.js` (locale en-IN, mode choice, transcript joining, error messages); `aiProvider.test.js` (server transcription EN, multipart request); `ai.test.js` (transcribe endpoint) | ✅ logic · 🖐 needs a real mic: manual step M1 |
| 2 | Telugu voice input | `speech.test.js` (te-IN); `aiProvider.test.js` (TE transcription, `language=te` sent); `ai.test.js` (TE transcription over HTTP) | ✅ logic · 🖐 manual M2. Supported in Chrome/Edge and via server Whisper; **not** in Firefox's own engine, and varies in Safari |
| 3 | Text-based generation | `aiProvider.test.js` (EN and TE end to end, re-ask on bad JSON); `aiPolicy.test.js` (normalisation, no invented expiry, department matching, no emergency); `ai.test.js` (HTTP, nothing saved, audit without text) | ✅ (fake provider) |
| 4 | Telugu translation | `aiProvider.test.js` (EN→TE incl. dropped-number warning); `ai.test.js` | ✅ |
| 5 | English translation | `aiProvider.test.js` (TE→EN); `ai.test.js`; `aiPolicy.test.js` (Telugu left in English text is flagged) | ✅ |
| 6 | Editing generated announcements | `ai.test.js` (edit a language version: review cleared, `editedAfterGeneration`, AI flag cannot be removed, other version untouched); `editorModel.test.js` | ✅* |
| 7 | Saving drafts | `ai.test.js` (status `draft`, originalText, both versions, metadata); `editorModel.test.js` (body never sets status) | ✅* |
| 8 | Submitting for approval | `ai.test.js` (blocked without review → `aiReview`; after review → `pending`; staff publish → 403); `editorModel.test.js` | ✅* |
| 9 | Unauthorized access | `ai.test.js` (no token 401; viewer, operator, principal 403); `permissions.test.js` | ✅* |
| 10 | Invalid AI responses & API failures | `aiProvider.test.js` (prose, non-JSON, refusal, 5xx, timeout, network, 401, 429); `ai.test.js` (502 codes, failure audited, next request recovers) | ✅ |
| 11 | Missing API keys | `aiProvider.test.js`; `ai.test.js` (status reason, 503 `AI_NOT_CONFIGURED`, validation and manual announcements still work) | ✅* |
| 12 | Rate limiting & error recovery | `ai.test.js` (429 `RATE_LIMITED` after the per-minute limit, other users unaffected); provider retry tests | ✅* |

\* These rows include database-backed assertions from `ai.test.js`, which still have to be run on your machine. The pure and provider-level parts already passed here.

## Mutation check (the tests catch real regressions)

Each line below was deliberately broken one at a time, and the AI suites were re-run. A failing suite means the mutation was caught:

fact guard disabled · expiry without time cue · emergency category allowed · emergency priority allowed · translation preservation check disabled · placeholder check disabled · webm audio detection removed · non-retryable errors retried · provider 429 mapping removed · missing-key check removed · AI review gate removed · retry on bad output removed. **All caught.**

## Commands you can run

```powershell
# All automated tests (needs internet once for the MongoDB test binary)
cd backend;  npm test
cd ..\frontend; npm test; npm run build

# Live checks against your running backend + MongoDB (real key or AI_PROVIDER=mock)
cd ..; powershell -ExecutionPolicy Bypass -File .\verify-phase7.ps1 -RunUnitTests
```

## Manual test steps (browser)

| Step | What to do | Expected |
|---|---|---|
| M1 | Chrome or Edge, `http://localhost:5173`, staff, **AI Assistant**, language English, **Speak**, allow the mic, say the example sentence, Stop | Red *Listening…* state with countdown, then the text appears in *Original text* and can be edited |
| M2 | Same with **తెలుగు**, say *"రేపు CSE రెండో సంవత్సరం విద్యార్థులకు అంతర్గత పరీక్ష ఉంది"* | Telugu text appears. If the browser says the language is not supported, tick *Use server recognition* (needs a key) |
| M3 | Block the microphone in site settings, press Speak | Clear "Microphone permission was blocked…" message |
| M4 | Firefox, same page | Without a key: message that voice is unavailable. With a key: recording, *Processing…*, then text |
| M5 | **Generate** the example | Title, description and LED text in both languages. *Missing information* asks for the time and venue. End date stays empty |
| M6 | Edit the Telugu title, switch to *Side by side* | Both versions editable side by side, LED preview updates |
| M7 | **Save draft** | Opens the announcement with status Draft and the *AI-assisted* card ("Not yet confirmed as reviewed") |
| M8 | Back to editing (goes to the AI editor), choose screens and end time, **Submit** without ticking the review box | Message asking you to confirm the review |
| M9 | Tick the box, **Submit** | Status *Pending approval*. Principal sees the AI card on the review page. Approval and publishing work as in Phases 4–6 |
| M10 | Set `OPENAI_API_KEY=` (empty), restart backend | Editor shows *AI unavailable*. Manual writing, saving and submitting still work |
| M11 | Set `AI_RATE_LIMIT_PER_MINUTE=2`, restart, generate 3 times quickly | Third attempt: "AI request limit reached (2 per minute)… Your text has not been changed." |
| M12 | Sign in as viewer or operator, open `/announcements/ai` | Access denied page, no AI menu item |
