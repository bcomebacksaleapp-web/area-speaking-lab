# AREA Speaking Lab

Mobile-first PWA for practising workplace English speaking with the **AREA** framework
(**A**nswer · **R**eason · **E**xample · **A**ction), aimed at Thai construction professionals.
UI is Thai; practice content is English.

## Three speaking frameworks

| Mode | Steps | Best for |
|---|---|---|
| **AREA** | Answer → Reason → Example → Action | phrasing a clear spoken answer |
| **SCQA** | Situation → Complication → Question → **Answer** | communication: executive reports, presenting an idea (short answer) |
| **SCQR** | Situation → Complication → Question → **Resolution** | problem solving: fix-it meetings, recovery plans (ordered multi-step plan) |

Switch on the dashboard or the scenario page. SCQA and SCQR share the same 16 situations; only the last step
differs (SCQA = one concise recommendation, SCQR = "First… Then… Finally…" plan). The coach judges structure per step:
background, a "but/however" problem, a real question, and either a direct answer (SCQA) or an ordered plan
(SCQR — a one-line answer is flagged as incomplete). Sessions store their framework; sessions saved before SCQA
existed with the old 4-step mode are treated as SCQR/AREA by their step names.

### Think first, then speak (🧠 คิดก่อนพูด)

SCQR to *think*, AREA to *phrase* — available when the AREA framework is selected (dashboard button or scenario page).
Step 1: write a short SCQR plan (Thai or English; Resolution as ordered steps). Step 2: speak the English answer step by
step with AREA; each AREA step shows the plan notes that feed it (Answer ← Question/Resolution, Reason ← Complication,
Example ← Situation, Action ← Resolution). The result screen adds a plan check: sections filled, whether the Resolution
has several steps, and what share of the plan's English keywords/numbers you actually said (digits match number words,
e.g. 3 ↔ "three"). A Thai-only plan cannot be matched against English speech, so no coverage is claimed. The plan check is
guidance and not part of the 100-point score. Plans are saved with the session and shown in the review screen.

## Run

```bash
npm install
npm run dev        # http://localhost:5173  (microphone works on localhost / HTTPS only)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
npm test           # coach / data unit tests (Node >= 22.6)
```

Stack: React 19 + TypeScript + Vite. Runtime dependencies are only `react` and `react-dom`;
charts, routing, the service worker and storage are hand-written.

## Features by phase

| Phase | Status | What |
|---|---|---|
| 1 | ✅ | Dashboard (sessions, minutes, streak, avg score, AREA completion, charts, recent history) and the AREA engine: full A-R-E-A, one stage, random question, timed challenge (20/30/45/60 s per stage by level). The four answers are combined into one response. |
| 2 | ✅ | Start/stop recording with live timer, Web Speech API transcription with interim text, editable transcript, replay of recorded audio, clear & retry, mic-permission and unsupported-browser handling. |
| 3 | ✅ | Coach: 25 pts each for AREA structure, grammar, vocabulary, clarity; Thai explanations, grammar corrections, better sentences, missing AREA parts, recommended vocabulary, suggested full answer. Local rule-based by default; optional backend. |
| 4 | ✅ | 68 scenarios (36 AREA + 16 SCQA + 16 SCQR) in 5 categories / 4 levels (English question, Thai translation, vocabulary, AREA sample sequence) and a searchable bank of 350 English–Thai terms with IPA, example sentence, category and favourites. |
| 5 | ✅ | Progress charts (score over time, per-category averages, minutes), session review & delete, JSON export / import (merge or replace), PWA manifest + offline service worker. |

## Speech support (be honest about the browser)

| Feature | Safari iOS | Chrome / Edge desktop | Firefox |
|---|---|---|---|
| Speech-to-text (`SpeechRecognition`) | yes (needs internet; Siri/Dictation enabled) | yes (needs internet) | **no** — type the answer |
| Audio recording (`MediaRecorder`) | yes | yes | yes |
| Text-to-speech | yes | yes | yes |

The app never pretends recognition works: when unavailable it shows a warning and the mic button
only records/times; the transcript box stays editable so users can type.
**Audio replay is OFF by default on iOS** (Settings → "บันทึกเสียงเพื่อเล่นซ้ำ") because running
`MediaRecorder` and `SpeechRecognition` at once is unreliable on iPhone Safari.

## Optional AI coach (never put keys in the frontend)

Settings → AI Coach → enter *your own* backend URL and enable. The frontend sends only to that URL;
the backend holds the API key and calls any model.

```http
POST <endpoint>
{ "question": "...", "level": 1-4, "mode": "full|stage|timed",
  "answers": {"answer":"","reason":"","example":"","action":""},
  "evaluated": ["answer","reason","example","action"], "durationSec": 42, "language": "th" }
```

Response (all fields optional; invalid or missing ones fall back to the local result):

```json
{ "scores": {"structure": 20, "grammar": 18, "vocabulary": 15, "clarity": 22},
  "grammar": [{"wrong": "we was", "right": "we were", "thai": "..."}],
  "betterSentences": [{"original": "...", "better": "...", "thai": "..."}],
  "vocabulary": [{"word": "root cause", "thai": "สาเหตุที่แท้จริง"}],
  "notes": ["Thai explanation ..."],
  "suggested": "A natural complete English answer." }
```

The endpoint needs CORS enabled for the app's origin. On any failure the app falls back to local
feedback and says so.

## Cloud sync (optional, off by default)

Settings → ซิงก์ข้อมูลหลายเครื่อง. Sessions and favourites sync between devices signed in with the same Google account via
Firebase Auth + Firestore (free Spark plan). Settings (voice, AI endpoint) and audio never sync. Firebase is lazy-loaded, so it costs
nothing when off. Setup (once): create a Firebase project + web app, create Firestore `(default)`, enable Google sign-in, add the
site domain under Authorized domains, publish owner-only Rules (the Settings screen shows the snippet), then paste the web
`firebaseConfig` in Settings on every device (or set it in `src/firebaseConfig.ts`). Never use a service-account JSON.
Layout: `users/{uid}/sessions/{id}` and `users/{uid}/meta/favorites`. Merge = newest `updatedAt` per session wins;
deletions travel as tombstones (`src/lib/merge.ts`, unit-tested). Status: merge/planning logic and config parsing are tested;
**the live Firebase connection and Google sign-in (especially from the iPhone Home-Screen app) are untested** until a project is configured.

## Shared vocabulary with SITE VOCAB

AREA Speaking Lab and **SITE VOCAB** (the construction flashcard app: daily lessons, flashcards, Thai readings, streak) share
one word bank and one learning progress.

- **Word bank:** `src/data/vocabSite.ts` adds SITE VOCAB's 144 terms that AREA did not have (IPA written for this app, Thai
  reading from SITE VOCAB), plus Thai readings for the 64 terms both apps already had. Filter **🦺 SITE VOCAB** on the vocab page.
  SITE VOCAB in turn ships AREA's 287 other terms (its Thai readings for those are generated from AREA's IPA).
  New terms have no pre-generated voice clip yet, so they use the device voice.
- **Progress:** favourites (⭐) and **✓ จำได้แล้ว** sync through `users/{uid}/shared/vocab`
  `{ known: {term: {v, t}}, fav: {term: {v, t}} }` (term = lower-case English, newest `t` wins per term, written with
  `merge: true` so two apps writing different terms never overwrite each other). Logic in `src/lib/sharedVocab.ts`,
  tested in `scripts/sharedVocab.test.ts`.
- **Requirement:** both apps use the **same Firebase project** and sign in with the **same Google account** (same uid). The
  owner-only Rules (`match /{document=**}`) already cover the new path.
- **Practice link from SITE VOCAB:** SITE VOCAB's daily lesson suggests the 3 scenarios that use today's words most and links
  to `…/#practice=<scenarioId>&words=a,b,c`. AREA opens that scenario directly and shows a "ศัพท์วันนี้จาก SITE VOCAB" card
  that ticks each word once the answer uses it (`src/lib/deepLink.ts`, tested). On iPhone a link opens Safari, not the
  Home-Screen app; with cloud sync on, the session still reaches the installed app.
- **Not shared:** sessions/scores (AREA), daily lessons, streak and recordings (SITE VOCAB).
- Status: merge logic unit-tested and the vocab page checked in a browser; the live two-app sync is **untested** until both
  apps point at a real Firebase project.

## Thai male voices (pre-generated clips)

Web Speech cannot give a Thai **male** voice on iPhone (iOS ships only the female voice "Kanya"). So the app ships
pre-generated audio clips of every Thai text it reads aloud (the Thai translation of each question and the Thai meaning of
each vocabulary term, 402 texts), in three male voices. Pick one in **ตั้งค่า › เสียงไทย** (🎙). Works on iPhone and offline
once a clip has been played (clips are cached in a separate cache that survives app updates).

- **Voices:** `MMS-TTS-THAI-MALEV1`, `MMS-TTS-THAI-MALEV2`, `MMS-TTS-THAI-MALE-NARRATOR` by
  [VIZINTZOR on Hugging Face](https://huggingface.co/VIZINTZOR) (VITS models fine-tuned from Meta MMS-TTS Thai).
  Related tooling: [VachanaTTS](https://github.com/VYNCX/VachanaTTS), [PyThaiTTS](https://github.com/PyThaiNLP/PyThaiTTS).
- **Generation:** `tools/tts/` (scripts are tracked; the Python venv and the ~330 MB models are gitignored) → `texts.mts` lists the texts, `gen.py` writes
  `public/tts/<voice>/<key>.mp3` (32 kbps mono) and `public/tts/index.json`. The key is `ttsKey(text)` (`src/lib/ttsKey.ts`).
  After adding or changing Thai texts, regenerate; texts without a clip fall back to the device voice.
- **Limits:** only these fixed texts have clips (not Thai typed or generated at run time). The "tone style" setting (playful, calm, serious, deep...) applies to both device voices (pitch/rate) and clips (playback speed; pitch follows speed except in "normal"/"calm"). Quality was judged by ear only, not measured.
- **Licensing — read before sharing the app:** none of the three models declares a licence. The NARRATOR model card says its training
  voice was recorded from Play.ht (a commercial service), and the MMS base model from Meta is non-commercial (CC BY-NC 4.0).
  Treat the clips as **personal / non-commercial use**; do not publish or sell them without checking the rights.

### English male voices (pre-generated clips)

Same idea for English read-aloud (questions, sample answers, vocabulary words and example sentences; 976 texts) in four male voices:
Michael and Adam (US), George and Lewis (UK), generated with [Kokoro-82M](https://github.com/hexgrad/kokoro) (Apache-2.0).
Pick one in **ตั้งค่า › เสียงอังกฤษ**. Files: `public/tts_en/`; generator: `tools/tts/gen_en.py` (texts from `texts_en.mts`).
Pauses follow the punctuation as the Kokoro model renders it (no separate breath-pause control). Only these exact texts have clips (the coach's suggested answer is generated per session, so it uses the device voice).
**No Singaporean-accent voice:** no usable open model was found (only undocumented Singlish research voices), so it is not included.

## Oxford Learner's Dictionaries

Each vocabulary card has a "📚 Oxford ↗" link that opens that word on oxfordlearnersdictionaries.com in a new tab. No Oxford
content is copied or stored in the app (their content/ToS; no API key needed).

## Data

All data lives in `localStorage` (`area-speaking-lab/v1`): sessions (date, question, the four answers,
transcript, duration, score, feedback), favourites and settings. Recorded audio is **not** persisted or
exported (kept in memory for replay during the current session only).
**Safari and the installed Home-Screen app have separate storage** — back up with Settings → JSON export.

## Update notification

A new release installs in the background and *waits* (`sw.js` has no `skipWaiting` on install), then a banner
"🆕 มีเวอร์ชันใหม่ — อัปเดต / ภายหลัง" appears (not during a practice, so answers are never lost). Tapping
**อัปเดต** activates the new worker and reloads once. The app looks for a new version every time it returns to
the foreground and hourly; Settings → "ตรวจหาเวอร์ชันใหม่" checks manually. **To ship a release:** bump `VERSION` in
`public/sw.js` and `version` in `package.json`, build, push `dist/` to `gh-pages`.
Tested: banner logic/UI with a simulated waiting worker, and **confirmed on a real iPhone** (installed app received the banner and updated to the new version via v0.3.0 → v0.4.0).

## Install on iPhone

Host `dist/` on any HTTPS static host (GitHub Pages works: all paths are relative), open in **Safari** →
Share → Add to Home Screen. Microphone on iOS requires HTTPS.

## Code map

```
src/lib/coach.ts     rule-based evaluation, grammar rules, optional AI call + response validation
src/lib/speech.ts    useRecorder (recognition + MediaRecorder + timer), text-to-speech, error messages
src/lib/storage.ts   localStorage store, import/export validation
src/lib/stats.ts     streak, completion rate, aggregates
src/data/            scenarios (AREA), scqr (SCQA + SCQR scenarios), vocabulary, category/level/stage metadata
src/pages/           Dashboard, Library (scenarios), Practice (engine), Vocab, Progress/Review, Settings
public/sw.js         network-first service worker (bump VERSION on release)
scripts/coach.test.ts
```

## Testing status

Verified in a desktop browser (375 px emulation): full AREA and SCQR flows, timed auto-stop, recording state
machine (with a mocked recognizer), permission-denied handling, vocab search, favourites, review/delete,
export/import round trip, production build, manifest + files.
**Verified by the owner on a real iPhone (Safari):** the microphone works (permission prompt and speech-to-text).
**Verified by the owner on a real iPhone:** the in-app update banner and update flow.
**Not verified:** service-worker offline mode (the embedded test browser
cannot register any service worker, not even an empty one), audio replay on iPhone (off by default).

Known limits: the local coach checks *structure and language*, not whether the answer is on topic; the local grammar checker only catches ~25 common patterns (it is a coach, not a
parser); speech recognition accuracy depends on the browser.
