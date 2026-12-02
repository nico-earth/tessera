<div align="center">

# Tessera

**Say what you need. It takes shape.**

An adaptive AI interface that replaces the chat log with *workspaces*:
ask for a day trip and you get a map and a timeline, ask for a dessert and you get a recipe card you can scale,
ask for a proposal and you get a document that is also a slide deck. Then you edit it with your hands or your voice.

Web app · installable PWA · Android app · works with Claude, OpenAI or Gemini · demo mode with no key

<img src="docs/demo/intent.gif" width="250" alt="Typing a request: the screen morphs into a day-trip itinerary"> <img src="docs/demo/recipe.gif" width="250" alt="Scaling a recipe and swapping an ingredient updates sugar per serving"> <img src="docs/demo/slides.gif" width="250" alt="A proposal flips from document to slides without regenerating">

<sub>Intent → itinerary · scale and swap a recipe · document ⇄ slides (recorded in demo mode)</sub>

</div>

> **Status: prototype (v0.x).** It works end to end and is fun to use, but expect rough edges, breaking changes and prompts that are still being tuned. Issues and ideas are very welcome.

---

## Why

Today's assistants are the **second generation** of AI interfaces: you ask, it replies, and the useful part ends up buried in a scrolling transcript. To change one thing you write another message and get a whole new wall of text.

Tessera is an experiment in what a **third generation** could feel like:

- **The answer is a thing, not a message.** The model picks a *shape* (itinerary, recipe, document, calculator, decision, guide, list, lesson, places, or a free-form canvas) and fills it with structured data. The app renders it as a real, interactive UI.
- **You edit it directly.** Drag stops, swap ingredients, move sliders, tick boxes. Your edits are the source of truth.
- **You refine it by talking to it.** "Make it rain-proof" sends the *current* workspace (including your edits, and whatever you pointed at) back to the model, which returns a new version.
- **Agency stays legible.** Every space keeps a version history (You vs. the AI, with the instruction), changes glow, every AI change can be undone, and "Why this shape?" explains the choice and its assumptions.
- **Numbers are computed, not guessed.** For calculators and decisions the model writes *formulas* and *weights*; the app does the arithmetic.

## Features

| Shape | Try saying… | What you can do with it |
|---|---|---|
| 🗺️ **Itinerary** | "Plan a day trip to Bruges from Brussels" | Map + timeline; reorder stops and change durations (the day re-flows with travel estimates), walk/transit/drive, packing list, open stops in Maps |
| 🥧 **Recipe** | "A low-sugar holiday dessert" | Scale servings, swap ingredients and watch sugar per serving update, step timers, Cook mode (big text, screen stays awake, read aloud) |
| 📄 **Document ⇄ Slides** | "A proposal for a sales presentation" | Edit in place, flip to slides without regenerating, present full screen with speaker notes, copy as Markdown |
| 🧮 **Calculator** | "Can I afford a €350,000 home?" | Sliders recalc instantly with no model call; formulas parsed by a tiny evaluator (no `eval`) and checked on the server |
| ⚖️ **Decision** | "Which laptop should I buy?" | Options scored 0–10 against weighted criteria; drag "how much it matters" and the ranking re-sorts live; must-haves rule options out |
| 🧭 **Guide** | "My Wi-Fi keeps dropping" / "a 10-minute stretch" | One step at a time with Yes/No branching; routines get a full-screen player with countdown ring and voice cues |
| 🛒 **List** | "Shopping list for this recipe" | Big tick boxes, aisle sections, quick add, share as text. Recipes and trips can spawn lists from themselves |
| 🎓 **Lesson** | "Teach me the basics of investing" | Course plan + lesson cards, quick checks with explanations, flashcards that remember what you know |
| 📍 **Places** | "Brunch near me with outdoor seating" | The model describes *what* to look for; the app queries live OpenStreetMap data (Overpass API, no key) with distance, open-now, directions |
| ✨ **Canvas** | "Make me a monthly budget" | Anything else, composed from blocks: text, table, checklist, number tiles, charts, timeline, map, cards and settings controls |

Plus:

- **Preview layout first** (optional): the model sketches the layout (shape, parts, assumptions, one question). You rearrange it, then hit *Build it*.
- **Memory**: lasting preferences ("follows a low-sugar diet") sent with every request. The model can propose new ones; you choose *Ask me*, *Automatic* or *Off*.
- **Voice**: Web Speech API in the browser, Android's own recognizer and TTS in the app. Text, voice, chips and taps all become the same intent object.
- **Responsive**: phone first; at ≥1000 px it becomes a three-pane desk (spaces · workspace · live history).

### See it move

| Calculator: the model writes formulas, the app does the maths | Decision: drag what matters, the ranking updates live |
|:---:|:---:|
| <img src="docs/demo/calculator.gif" width="300" alt="Dragging home price and deposit sliders recalculates the monthly repayment instantly"> | <img src="docs/demo/decision.gif" width="300" alt="Dragging criteria weights re-scores three laptops live"> |

No model call happens while you drag: the numbers come from `public/formula.js` and the weighted scores are computed in the app.

<p align="center">
<img src="docs/screenshots/canvas.png" width="180" alt="Canvas budget"> <img src="docs/screenshots/guide.png" width="180" alt="Guide"> <img src="docs/screenshots/places.png" width="180" alt="Places"> <img src="docs/screenshots/list.png" width="180" alt="Shopping list"> <img src="docs/screenshots/preview.png" width="180" alt="Preview layout">
</p>

<p align="center"><img src="docs/screenshots/desktop.png" width="760" alt="Three-pane desk layout on a wide screen"></p>

## Quick start

Requires **Node.js 20+**.

```bash
git clone https://github.com/nico-earth/tessera.git
cd tessera
npm install
npm run build      # bundles the in-browser engine into public/build/

npm run mock       # demo mode: sample workspaces, no API key needed
# or, live:
ANTHROPIC_API_KEY=sk-ant-... npm start
```

Open <http://localhost:3000>.

On Windows PowerShell: `$env:ANTHROPIC_API_KEY="sk-ant-..."; npm start`.

Prefer a file? Copy `.env.example` to `.env` (it is git-ignored), fill it in, and run `node --env-file=.env server/index.js` (Node's built-in loader, 20.6+).

### Two ways to use a key

1. **Server key** (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or `GEMINI_API_KEY` in the environment). The key stays on the server and never reaches the browser.
2. **Bring your own key** in **Settings ⚙️**. The same engine runs in the browser or Android app and calls the provider directly. The key is stored only on that device.

With no key anywhere, Tessera runs in **demo mode** with built-in sample workspaces.

## Configuration

All optional except one key for live mode. See [`.env.example`](.env.example).

| Variable | Default | Meaning |
|---|---|---|
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` | – | Set one for live mode |
| `PROVIDER` | first key found, Claude first | `anthropic` \| `openai` \| `gemini` |
| `MODEL` | provider default | e.g. `claude-opus-5-5`, `gpt-6.2-sol`, `gemini-3.8-flash` |
| `EFFORT` | `medium` | `low` \| `medium` \| `high` thinking effort (lower = faster shapes) |
| `CLAUDE_FALLBACKS` | `on` | Claude only: server-side refusal fallbacks |
| `PORT` | `3000` | HTTP port |
| `ACCESS_CODE` | – | If set, the app requires this code (cookie for 30 days). `npm run phone` sets a random one |

### AI providers

All three share the same prompts, schemas, validation and retry loop (`core/engine.js`); only the adapters in `core/providers/` differ.

| | Claude (default) | OpenAI | Gemini |
|---|---|---|---|
| API | Messages (official SDK), streamed | Responses API, streamed (`fetch`) | `generateContent` (`fetch`) |
| Tools | `show_*` tools, `tool_choice: auto` | same schemas as `function` tools, `tool_choice: "required"` | `functionDeclarations`, mode `ANY` |
| Thinking | adaptive + `effort` | `reasoning.effort` | `thinkingConfig.thinkingLevel` |
| Retry after a schema error | `tool_result` with `is_error` | `function_call_output` + `previous_response_id` | model turn resent + `functionResponse` |
| Live title while generating | yes | yes | no |

The prompts were tuned on Claude, so other models may pick layouts a little differently. New model? Choose **Custom…** in Settings and type its ID.

## Try it on your phone

**Over the internet (HTTPS tunnel):**

```bash
npm run phone          # or: npm run phone:mock
```

Starts the server plus a free Cloudflare quick tunnel and prints a **QR code**. Scan it, and Chrome opens Tessera over HTTPS (needed for the microphone and "Install app"). The link carries a random access code so strangers can't spend your API key; it lives as long as the terminal stays open. The first run downloads `cloudflared` (~40 MB).

**Over USB (nothing exposed):** enable USB debugging, run `adb reverse tcp:3000 tcp:3000`, then `npm start` and open `http://localhost:3000` on the phone.

## Android app

The Android app is the same web UI wrapped with [Capacitor 8](https://capacitorjs.com). It talks to the AI provider **directly from the phone** with the key you enter in Settings, so no server is needed once it's installed.

**Prerequisites:** [Android Studio](https://developer.android.com/studio) (Android SDK API 36; it bundles Java 21).

```bash
npm install
npm run build:android   # bundle engine → copy public/ to www/ → cap sync android
npm run android         # open android/ in Android Studio
```

> **Keep AGP 8.13 / Gradle 8.14.3.** If Android Studio offers to upgrade the Android Gradle Plugin, choose *Don't ask for this project*. Those are the versions Capacitor 8 is tested with; newer AGP breaks the build. Building from a terminal also works: `cd android && ./gradlew assembleDebug` (`.\gradlew.bat` on Windows).

The debug APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`.

### Release signing (for your own builds)

Release signing is read from `android/keystore.properties`, which is **git-ignored**, as are `*.jks` / `*.keystore`.

1. Create a key once (inside `android/`):
   `keytool -genkeypair -v -keystore my-release.jks -alias my-key -keyalg RSA -keysize 2048 -validity 10000`
2. Copy `android/keystore.properties.example` to `android/keystore.properties` and fill in the file name, alias and passwords.
3. `npm run build:android`, then in `android/`: `./gradlew assembleRelease`.

Back up the `.jks` and its passwords somewhere safe and private: every future update must be signed with the same key. Raise `versionCode` in `android/app/build.gradle` for each build you hand out.

## How it works

```
 voice / text / tap ──► intent ──► POST /api/shape (SSE) ──► LLM (one tool call)
                                        │                          │
                         progress: shape, title (early)    JSON that fills exactly
                                        ▼                   one shape's schema
                     skeleton morphs into that shape  ◄──────────────┘
                                        ▼
               renderer for that shape ──► you edit directly ──► new version ("You")
                                        ▼
       "make it rain-proof" + current workspace (+ what you pointed at) ──► new version ("AI")
```

- **Shape contract** (`core/schema.js`): one tool per shape (`show_itinerary`, `show_recipe`, `show_canvas`, …). The model picks the shape by picking the tool. The server validates the input against that shape's JSON schema and, if anything is off, hands the errors back for a fix (up to 3 tries). A single strict union schema turned out too large for the API's grammar compiler, hence small per-shape tools.
- **Streaming peek** (`core/engine.js`): the tool name arrives first, so the UI morphs into the right skeleton immediately, and the title is fished out of the partial JSON as it streams.
- **Stateless, edit-aware refinement**: every request carries the *current* workspace, including hand edits, plus an optional focus target ("point the AI at this").
- **Persistence**: spaces live on the device (`localStorage`), up to 60 versions each.
- **One engine, three runtimes**: `core/` runs on the Node server, and is bundled by esbuild into `public/build/engine.js` for direct mode in the browser and in the Android app.

Adding a shape = a schema in `core/schema.js` + a renderer in `public/shapes/` + a sample in `core/mock.js`.

## Project layout

```
core/      engine.js (provider-neutral loop) · providers/{anthropic,openai,gemini}.js
           schema.js (shape contract) · prompt.js · mock.js (demo data)       ← shared by server + app
server/    index.js (HTTP + SSE + /api/propose) · engine.js (env-key wrapper)
client/    esbuild entry points → public/build/{engine,native}.js   (generated, not committed)
public/    app.js (desk, dock, history) · settings.js · views/ · shapes/*.js
           input.js (voice) · store.js · api.js (direct / server / demo) · formula.js · sw.js
scripts/   build.js (bundle, www/, cap sync) · phone.js (tunnel + QR) · patch-plugins.js
android/   Capacitor Android Studio project
test/      node:test suites
```

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Run the server (live if a key is set, demo otherwise) |
| `npm run dev` | Same, restarting on file changes |
| `npm run mock` | Force demo mode |
| `npm run phone` / `phone:mock` | Server + HTTPS tunnel + QR code |
| `npm run build` | Bundle the engine for the browser into `public/build/` |
| `npm run build:android` | Build + copy to `www/` + `cap sync android` |
| `npm run android` | Open the Android project in Android Studio |
| `node scripts/record-demo.mjs [all\|intent\|recipe\|slides\|calculator\|decision]` | Re-record the README GIFs from demo mode into `docs/demo/` (needs `npm i --no-save playwright gifenc pngjs` and `npx playwright install chromium` once) |
| `npm test` | Schema rules, sample workspaces, provider adapters, diagnostics |

## Deploy

Any Node 20+ host works (Render, Railway, Fly.io…): build command `npm install && npm run build`, start command `npm start`, and set one API key as a secret. Use HTTPS so voice input and the service worker work on phones.

With Docker:

```bash
docker build -t tessera .
docker run -p 3000:3000 -e ANTHROPIC_API_KEY=sk-ant-... tessera
```

## Privacy and security notes

- **Server mode**: the key is read from the environment and never sent to the browser. Requests go from your server to the provider you configured.
- **Direct mode / Android**: the key is stored in the device's private storage and sent only to that provider's API. Anyone with your unlocked device could read it, so use a key with a **spending limit**.
- **Exposing the server publicly**: set `ACCESS_CODE`, or anyone who finds the URL can spend your key.
- **Places** queries go to the public Overpass API, and map tiles come from `tile.openstreetmap.org`. Please respect the [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/); for heavy use, point Leaflet at your own tile provider.
- **Diagnostics** (Settings) shows full error reports with keys blanked out, so they're safe to paste into an issue.

Found a security problem? Please open a private [security advisory](../../security/advisories/new) rather than a public issue.

## Roadmap ideas

Week planner · project board · message composer · shapes feeding each other more · spatial / wake-word input · sync between devices.

## Contributing

Issues and pull requests are welcome. Please run `npm test` before opening a PR, and never commit keys, `.env` files or signing material (the `.gitignore` already blocks the usual suspects).

## License

[MIT](LICENSE) © 2026 Nicolas Lee

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL). Maps rendered with [Leaflet](https://leafletjs.com) (BSD-2-Clause).
Claude is a trademark of Anthropic; ChatGPT/OpenAI of OpenAI; Gemini of Google. Tessera is an independent project and is not affiliated with or endorsed by any of them.
