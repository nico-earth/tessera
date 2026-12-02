// Tessera: the app shell. A "desk" of persistent spaces, a dock for intent (text or voice),
// and a renderer that turns whichever shape Claude chose into a familiar, editable interface.
import { el, $, editable, icon, timeAgo } from "./util.js";
import { store } from "./store.js";
import { shape as callShape, propose as callPropose, health, mode } from "./api.js";
import { settings, setSetting, applyAppearance, memoryStore } from "./settings.js";
import { planView } from "./views/plan.js";
import { settingsView } from "./views/settings.js";
import { voice, speak, intents } from "./input.js";
import * as itinerary from "./shapes/itinerary.js";
import * as recipe from "./shapes/recipe.js";
import * as documentShape from "./shapes/document.js";
import * as board from "./shapes/board.js";
import * as canvas from "./shapes/canvas.js";
import * as calculator from "./shapes/calculator.js";
import * as decision from "./shapes/decision.js";
import * as guide from "./shapes/guide.js";
import * as list from "./shapes/list.js";
import * as lesson from "./shapes/lesson.js";
import * as places from "./shapes/places.js";

const SHAPES = { itinerary, recipe, document: documentShape, calculator, decision, guide, list, lesson, places, canvas, board };
const STARTERS = [
  { glyph: "🗺️", label: "Plan a day trip", text: "Plan a relaxed day trip to Bruges from Brussels this Saturday, by train, with good food and not too much walking." },
  { glyph: "🥧", label: "Low-sugar holiday dessert", text: "Find me a holiday dessert recipe for a low-sugar diet that still feels festive. Serves 8." },
  { glyph: "📊", label: "Sales presentation proposal", text: "Write a proposal for a sales presentation pitching our inventory software to a 40-store retail chain. Goal: a paid pilot." },
  { glyph: "🧮", label: "Can I afford it?", text: "Can I afford a €350,000 home? We take home about €5,200 a month and have saved €70,000." },
  { glyph: "⚖️", label: "Help me choose", text: "Which laptop should I buy for university and travel, under €1,500? Battery life matters most." },
  { glyph: "🧭", label: "Fix something", text: "My Wi-Fi keeps dropping and is really slow in the evenings. Help me fix it." },
  { glyph: "🎓", label: "Teach me", text: "Teach me how the stock market works. I'm a complete beginner." },
  { glyph: "📍", label: "Find nearby", text: "Find a good brunch spot near me that's open now, ideally with outdoor seating." },
];
const PHASES = {
  null: ["Reading your intent…", "Choosing the right shape…"],
  itinerary: ["Laying out your day…", "Placing stops on the map…", "Checking travel times…"],
  recipe: ["Building the recipe card…", "Working out sugar swaps…", "Timing the steps…"],
  document: ["Outlining the document…", "Drafting each section…", "Writing speaker notes…"],
  board: ["Gathering the pieces…", "Arranging the cards…"],
  calculator: ["Setting up your numbers…", "Writing the formulas…", "Checking the maths…"],
  decision: ["Lining up the options…", "Weighing what matters…", "Scoring each option…"],
  guide: ["Working out the steps…", "Ordering quickest fixes first…", "Adding the branches…"],
  list: ["Gathering the items…", "Sorting by aisle…", "Rounding to what you'd buy…"],
  lesson: ["Planning the course…", "Writing the first lesson…", "Adding quick checks…"],
  places: ["Working out what to look for…", "Picking the area…", "Choosing useful filters…"],
  canvas: ["Choosing the building blocks…", "Arranging the layout…", "Filling in the details…"],
};

const state = {
  route: parseRoute(),
  busy: null, // { intent, shape, title, phase, started, abort, spaceId? }
  focus: null, // { kind, id, label }
  changed: new Set(),
  mode: "live",
  dismissedQuestions: new Set(),
  lastError: null,
  plan: null, // { intent, inputMode, loading, error, plan, note, abort }
};
applyAppearance();
const DISMISSED_KEY = "shape.memory.dismissed";
const dismissedMemory = new Set((() => { try { return JSON.parse(localStorage.getItem(DISMISSED_KEY)) || []; } catch { return []; } })());
const saveDismissed = () => { try { localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissedMemory].slice(-200))); } catch {} };

// ------------------------------------------------------------ routing
function parseRoute() {
  const m = location.hash.match(/^#\/s\/([\w-]+)/);
  if (m) return { name: "space", id: m[1] };
  if (location.hash === "#/forming") return { name: "forming" };
  if (location.hash === "#/settings" || location.hash === "#/settings/memory") return { name: "settings" };
  if (location.hash === "#/plan") return { name: "plan" };
  return { name: "desk" };
}
function go(hash) {
  if (location.hash !== hash) location.hash = hash;
  else onRoute();
}
function onRoute() {
  state.route = parseRoute();
  if (state.route.name === "space" && !store.get(state.route.id)) return go("#/");
  if (state.route.name === "forming" && !state.busy && !state.lastError) return go("#/");
  if (state.route.name === "plan" && !state.plan) return go("#/");
  state.focus = null;
  state.changed = new Set();
  render();
  $("#main").scrollTo?.(0, 0);
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", onRoute);

// ------------------------------------------------------------ rendering
function render() {
  renderRail();
  renderMain();
  renderActivity();
  renderDock();
}

function currentSpace() { return state.route.name === "space" ? store.get(state.route.id) : null; }

function renderRail() {
  const spaces = store.list();
  $("#rail").replaceChildren(
    el("a", { class: "brand", href: "#/" }, el("span", { class: "logo", "aria-hidden": "true" }), "Tessera"),
    el("button", { class: "new-space", onclick: () => { go("#/"); setTimeout(() => $("#intent")?.focus(), 50); } }, icon("plus"), " New space"),
    el("a", { class: `rail-item ${state.route.name === "settings" ? "on" : ""}`, href: "#/settings" }, el("span", {}, "⚙️"), el("span", { class: "rail-title" }, `Settings · ${memoryStore.list().length} memories`)),
    el("nav", { class: "rail-list" }, spaces.map((s) => {
      const ws = store.current(s);
      return el("a", { href: `#/s/${s.id}`, class: `rail-item ${state.route.id === s.id ? "on" : ""}`, "data-shape": ws.shape }, el("span", {}, SHAPES[ws.shape].meta.glyph), el("span", { class: "rail-title" }, ws.title));
    }))
  );
}

function renderMain() {
  const main = $("#main");
  const r = state.route;
  document.body.dataset.screen = r.name;
  const shapeNow = r.name === "space" ? store.current(currentSpace()).shape : r.name === "forming" ? state.busy?.shape : null;
  if (shapeNow) document.body.dataset.shape = shapeNow; else delete document.body.dataset.shape;
  if (r.name === "desk") main.replaceChildren(deskView());
  else if (r.name === "forming") main.replaceChildren(formingView());
  else if (r.name === "settings") main.replaceChildren(settingsView({ rerender: () => { renderMain(); renderRail(); }, toast, clearSpaces: () => store.clear(), spaceCount: () => store.list().length }));
  else if (r.name === "plan") main.replaceChildren(planView(state.plan, planHandlers));
  else main.replaceChildren(spaceView(currentSpace()));
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function deskView() {
  const spaces = store.list();
  return el("div", { class: "desk" },
    el("header", { class: "desk-head" },
      el("div", { class: "desk-top" }, el("p", { class: "eyebrow" }, greeting()), el("a", { class: "icon-btn gear", href: "#/settings", "aria-label": "Settings" }, el("span", { "aria-hidden": "true" }, "⚙️"))),
      el("h1", {}, "What are we working on?"),
      el("p", { class: "lede" }, "Say what you need. Instead of a chat, you get the thing itself: a plan, a recipe, a document. Edit it with your hands or your voice.")),
    (mode() === "demo" || mode() === "server-demo") && el("div", { class: "banner" }, "Demo mode: you'll see sample results. ", el("a", { href: "#/settings" }, "Add your Claude API key in Settings"), " to use the real thing."),
    state.locked && el("div", { class: "banner" }, "This copy of Tessera is protected. Open the full link (or scan the QR code) shown in your computer's terminal to unlock it on this device."),
    store.memoryOnly && el("div", { class: "banner" }, "Storage is blocked in this browser, so spaces won't be saved after you close the tab."),
    el("section", { class: "starters", "aria-label": "Try one" },
      STARTERS.map((s) => el("button", { class: "starter card", onclick: () => runIntent(s.text, "tap") }, el("span", { class: "starter-glyph" }, s.glyph), el("strong", {}, s.label), el("small", {}, s.text)))),
    spaces.length ? el("section", { class: "spaces" },
      el("h2", { class: "block-title" }, "Your spaces"),
      el("div", { class: "space-grid" }, spaces.map((s) => {
        const ws = store.current(s);
        return el("article", { class: "space-card card", "data-shape": ws.shape },
          el("a", { href: `#/s/${s.id}`, class: "space-link" },
            el("span", { class: "space-glyph" }, SHAPES[ws.shape].meta.glyph),
            el("strong", {}, ws.title),
            el("small", {}, ws.summary),
            el("span", { class: "space-meta" }, `${SHAPES[ws.shape].meta.label} · ${timeAgo(s.updatedAt)} · ${s.versions.length} version${s.versions.length > 1 ? "s" : ""}`)),
          el("button", { class: "mini danger", "aria-label": `Delete ${ws.title}`, onclick: () => { if (confirmDelete(ws.title)) { store.remove(s.id); render(); } } }, icon("trash")));
      }))) : null
  );
}

function confirmDelete(title) {
  // A small inline confirm rather than window.confirm, which blocks voice/automation.
  const t = Date.now();
  if (confirmDelete.pending === title && t - confirmDelete.at < 4000) { confirmDelete.pending = null; return true; }
  confirmDelete.pending = title; confirmDelete.at = t;
  toast(`Tap delete again to remove “${title}”`);
  return false;
}

function formingView() {
  const b = state.busy;
  if (!b && state.lastError) {
    const { intent, message } = state.lastError;
    return el("div", { class: "forming error" },
      el("p", { class: "eyebrow" }, "That didn't take shape"),
      el("h1", {}, message),
      el("blockquote", {}, intent),
      el("div", { class: "row" }, el("button", { class: "primary", onclick: () => runIntent(intent, "text") }, "Try again"), el("button", { class: "ghost", onclick: () => { state.lastError = null; go("#/"); } }, "Back to desk")));
  }
  const shapeKey = b.shape && SHAPES[b.shape] ? b.shape : null;
  return el("div", { class: "forming", "data-shape": shapeKey || "" },
    el("p", { class: "eyebrow", id: "phase", "aria-live": "polite" }, b.phase),
    el("h1", { class: b.title ? "" : "shimmer-text" }, b.title || "Taking shape"),
    el("blockquote", {}, b.intent),
    skeleton(shapeKey),
    el("button", { class: "ghost", onclick: () => b.abort.abort() }, "Cancel"));
}

function skeleton(shape) {
  const bar = (w, h = 14) => el("span", { class: "sk", style: { width: w, height: `${h}px` } });
  if (shape === "itinerary") return el("div", { class: "skeleton" }, el("span", { class: "sk map-sk" }), ...[1, 2, 3, 4].map(() => el("div", { class: "sk-row" }, bar("52px", 40), el("div", { class: "sk-col" }, bar("60%"), bar("90%", 10)))));
  if (shape === "recipe") return el("div", { class: "skeleton" }, el("div", { class: "sk-stats" }, bar("22%", 56), bar("22%", 56), bar("22%", 56), bar("22%", 56)), ...[1, 2, 3, 4, 5].map(() => el("div", { class: "sk-row" }, bar("48px"), bar("70%"))));
  if (shape === "document") return el("div", { class: "skeleton" }, ...[1, 2, 3].map(() => el("div", { class: "sk-card" }, bar("45%", 20), bar("95%", 10), bar("85%", 10), bar("60%", 10))));
  return el("div", { class: "skeleton" }, el("div", { class: "sk-morph" }, bar("100%", 90), bar("48%", 70), bar("48%", 70)));
}

function spaceView(space) {
  const ws = store.current(space);
  const mod = SHAPES[ws.shape];
  const ctx = makeCtx(space, ws);
  const body = el("div", { class: "shape-body" });
  try { mod.render(body, ws[ws.shape], ctx); }
  catch (e) { console.error(e); body.append(el("div", { class: "banner" }, "This version couldn't be drawn. Use undo or history to go back.")); }

  const q = ws.clarifyingQuestion && !state.dismissedQuestions.has(`${space.id}:${ws.clarifyingQuestion}`) ? ws.clarifyingQuestion : null;
  const historyIdx = space.cursor;
  const memSuggest = settings.learn === "ask" ? (ws.remember || []).filter((t) => !memoryStore.has(t) && !dismissedMemory.has(t.toLowerCase())) : [];
  return el("div", { class: `space ${state.busy?.spaceId === space.id ? "refining" : ""}`, "data-shape": ws.shape },
    el("header", { class: "space-head" },
      el("div", { class: "toolbar" },
        el("a", { class: "icon-btn back", href: "#/", "aria-label": "Back to desk" }, icon("back")),
        el("button", { class: "shape-badge", "aria-label": `Shape: ${mod.meta.label}. Change shape`, onclick: () => shapeSheet(space) }, mod.meta.glyph, " ", mod.meta.label, " ▾"),
        el("span", { class: "spacer" }),
        el("button", { class: "icon-btn", "aria-label": "Undo", title: "Undo", disabled: historyIdx === 0, onclick: () => step(space, -1) }, icon("undo")),
        el("button", { class: "icon-btn", "aria-label": "Redo", title: "Redo", disabled: historyIdx === space.versions.length - 1, onclick: () => step(space, 1) }, icon("redo")),
        el("button", { class: "icon-btn", "aria-label": "Read aloud", title: "Read aloud", onclick: () => { if (!speak(`${ws.title}. ${ws.summary}. ${mod.toText(ws[ws.shape])}`)) toast("Read-aloud isn't available here"); } }, icon("speaker")),
        el("button", { class: "icon-btn history-btn", "aria-label": "History", title: "History", onclick: () => historySheet(space) }, icon("history")),
        el("button", { class: "icon-btn", "aria-label": "Why this shape?", title: "Why this?", onclick: () => whySheet(space) }, icon("info"))),
      editable("h1", ws.title, (v) => ctx.commitTop((w) => { w.title = v; }, "Renamed the space"), { cls: "space-title" }),
      el("p", { class: "summary" }, ws.summary)),
    memSuggest.length ? el("div", { class: "remember card", role: "note" },
      el("span", { class: "ask-icon" }, "🧠"),
      el("div", {}, el("p", {}, "Remember this for next time?"),
        el("ul", {}, memSuggest.map((t) => el("li", {}, el("span", {}, t),
          el("button", { class: "chip action", onclick: () => { memoryStore.add(t, "claude"); toast(`Remembered: ${t}`); render(); } }, "Remember"),
          el("button", { class: "chip", onclick: () => { dismissedMemory.add(t.toLowerCase()); saveDismissed(); render(); } }, "No")))))) : null,
    q && el("div", { class: "ask card", role: "note" },
      el("span", { class: "ask-icon" }, "💬"),
      el("p", {}, q),
      el("div", { class: "row" },
        el("button", { class: "chip action", onclick: () => { state.focus = { kind: "question", id: "q", label: q, answering: true }; renderDock(); $("#intent")?.focus(); } }, "Answer"),
        el("button", { class: "chip", onclick: () => { state.dismissedQuestions.add(`${space.id}:${q}`); render(); } }, "Looks right"))),
    body);
}

function makeCtx(space, ws) {
  const commit = (mutator, note, opts = {}) => applyEdit(space, (w) => mutator(w[w.shape]), note, opts);
  return {
    changed: state.changed,
    title: ws.title,
    spaceId: space.id,
    commit,
    commitTop: (mutator, note, opts) => applyEdit(space, mutator, note, opts),
    focus: (target) => { state.focus = target; renderDock(); $("#intent")?.focus(); },
    run: (text) => runIntent(text, "tap"),
    spawn: (text) => runIntent(text, "tap", { source: store.current(space) }), // new space made from this one
    prompt: (prefix) => { const box = $("#intent"); box.value = prefix; box.focus(); autoGrow(box); box.setSelectionRange(prefix.length, prefix.length); },
    toast,
  };
}

// A direct manipulation: clone, mutate, record as a "you" version. Consecutive small edits of
// the same kind (e.g. tapping + on servings) coalesce into one version so undo stays meaningful.
function applyEdit(space, mutator, note, { coalesce = null, silent = false } = {}) {
  const ws = structuredClone(store.current(space));
  mutator(ws);
  ws.changeNote = note;
  const last = space.versions[space.cursor];
  const canMerge = coalesce && last.by === "you" && last.coalesce === coalesce && space.cursor === space.versions.length - 1 && Date.now() - last.at < 15000;
  if (canMerge) store.replaceLast(space, ws, note);
  else store.commit(space, ws, { by: "you", note, coalesce, silent });
  state.changed = new Set();
  scheduleRender();
}

// Re-render after the current pointer interaction finishes, so a blur-commit never eats a click.
let pointerDown = false, pending = false;
addEventListener("pointerdown", () => { pointerDown = true; }, true);
addEventListener("pointerup", () => { pointerDown = false; if (pending) setTimeout(flush, 0); }, true);
function scheduleRender() { pending = true; if (!pointerDown) setTimeout(flush, 0); }
function flush() {
  if (!pending) return; pending = false;
  const y = window.scrollY, my = $("#main").scrollTop;
  renderMain(); renderActivity(); renderRail();
  window.scrollTo(0, y); $("#main").scrollTop = my;
}

function step(space, delta) {
  if (store.move(space, delta)) {
    const v = space.versions[delta < 0 ? space.cursor + 1 : space.cursor];
    toast(`${delta < 0 ? "Undid" : "Redid"}: ${v.note}`);
    state.changed = new Set();
    pending = true;
    flush();
  }
}

// ------------------------------------------------------------ sheets (why / history / shape)
function sheet(title, ...content) {
  const close = () => { wrap.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  const wrap = el("div", { class: "sheet-wrap", onclick: (e) => { if (e.target === wrap) close(); } },
    el("div", { class: "sheet", role: "dialog", "aria-label": title },
      el("div", { class: "sheet-head" }, el("h2", {}, title), el("button", { class: "icon-btn", "aria-label": "Close", onclick: close }, icon("x"))),
      ...content));
  document.addEventListener("keydown", onKey);
  document.body.append(wrap);
  wrap.querySelector("button")?.focus();
  return close;
}

function whySheet(space) {
  const ws = store.current(space);
  const v = space.versions[space.cursor];
  sheet("Why this shape?",
    el("p", { class: "why" }, ws.why),
    el("dl", { class: "facts" },
      el("dt", {}, "You asked"), el("dd", {}, space.intent),
      el("dt", {}, "Last change"), el("dd", {}, `${v.by === "you" ? "You" : "Claude"}: ${v.note}`),
      el("dt", {}, "Engine"), el("dd", {}, ws._meta?.model || "unknown")),
    el("p", { class: "hint" }, "Not the right form? Pick another shape and Claude will convert it, keeping your edits."),
    el("button", { class: "ghost", onclick: () => { document.querySelector(".sheet-wrap")?.remove(); shapeSheet(space); } }, "Change shape"));
}

function shapeSheet(space) {
  const ws = store.current(space);
  const close = sheet("Show this as…",
    el("div", { class: "shape-options" },
      Object.entries(SHAPES).filter(([key]) => key !== "board" || ws.shape === "board").map(([key, mod]) => el("button", { class: `shape-opt card ${key === ws.shape ? "on" : ""}`, disabled: key === ws.shape, onclick: () => { close(); runIntent(`Show this as ${key === "canvas" ? "a canvas of building blocks (tables, charts, checklists…)" : `a ${mod.meta.label.toLowerCase()}`}.`, "tap"); } },
        el("span", { class: "space-glyph" }, mod.meta.glyph), el("strong", {}, mod.meta.label), el("small", {}, { itinerary: "Timeline + map", recipe: "Ingredients + steps", document: "Doc or slides", canvas: "Tables, charts, lists…", board: "Answer + cards" }[key]))),
      ws.shape === "document" && el("button", { class: "shape-opt card", onclick: () => { close(); applyEdit(space, (w) => { w.document._view = w.document._view === "slides" ? "doc" : "slides"; }, "Switched view", { silent: true }); } }, el("span", { class: "space-glyph" }, "🖼️"), el("strong", {}, ws.document._view === "slides" ? "Document view" : "Slides view"), el("small", {}, "Same content, instant"))));
}

function historySheet(space) {
  sheet("History", historyList(space, () => document.querySelector(".sheet-wrap")?.remove()));
}

function historyList(space, after) {
  return el("ol", { class: "history" }, [...space.versions.map((v, i) => [v, i])].reverse().filter(([v]) => !v.silent || v === space.versions[space.cursor]).map(([v, i]) =>
    el("li", { class: `${i === space.cursor ? "on" : ""} by-${v.by}` },
      el("button", { onclick: () => { store.jump(space, i); state.changed = new Set(); render(); after?.(); } },
        el("span", { class: "who" }, v.by === "you" ? "You" : "Claude"),
        el("span", { class: "what" }, v.note),
        v.instruction && v.by === "claude" ? el("q", {}, v.instruction) : null,
        el("time", {}, timeAgo(v.at))))));
}

function renderActivity() {
  const space = currentSpace();
  const box = $("#activity");
  if (!space) { box.replaceChildren(el("div", { class: "activity-empty" }, el("h3", { class: "block-title" }, "How this works"), el("ol", { class: "how" }, el("li", {}, "Say or type what you need."), el("li", {}, "Claude picks a shape: a plan, a recipe, a document or a board."), el("li", {}, "Edit anything directly, or point at something and ask for a change."), el("li", {}, "Every change is in history. Undo is always one tap.")))); return; }
  box.replaceChildren(el("h3", { class: "block-title" }, "History"), historyList(space));
}

// ------------------------------------------------------------ dock (the one input surface)
function renderDock() {
  const space = currentSpace();
  const ws = space && store.current(space);
  const b = state.busy;
  const dock = $("#dock");
  dock.hidden = state.route.name === "settings" || state.route.name === "plan";
  const prev = $("#intent");
  const draft = prev?.value || "";
  const hadFocus = document.activeElement === prev;

  const suggestions = b ? [] : ws ? ws.suggestions || [] : [];
  const previewChip = !b && state.route.name === "desk" ? el("button", { class: `chip preview-chip ${settings.previewFirst ? "on" : ""}`, "aria-pressed": String(settings.previewFirst), title: "Claude proposes a layout you can change before it builds", onclick: () => { setSetting("previewFirst", !settings.previewFirst); renderDock(); toast(settings.previewFirst ? "Preview first: Claude will propose a layout before building" : "Preview first: off"); } }, settings.previewFirst ? "👁 Preview first: on" : "👁 Preview first: off") : null;
  const box = el("textarea", { id: "intent", rows: "1", enterkeyhint: "send", "aria-label": space ? "Change something" : "What do you need?", placeholder: space ? (state.focus?.answering ? "Type your answer…" : state.focus ? `What should change about “${state.focus.label}”?` : "Change anything…") : "Plan, cook, write… just say it", oninput: (e) => autoGrow(e.target), onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit("text"); } } });
  box.value = draft;

  dock.replaceChildren(...[
    b && b.spaceId ? el("div", { class: "status", "aria-live": "polite" }, el("span", { class: "dot" }), el("span", { id: "phase" }, b.phase), el("button", { class: "chip", onclick: () => b.abort.abort() }, "Stop")) : null,
    !b && state.focus ? el("div", { class: "focus-pill" }, icon(state.focus.answering ? "chat" : "target"), el("span", { class: "focus-label" }, state.focus.answering ? `Answering: ${state.focus.label}` : state.focus.label), el("button", { class: "mini", "aria-label": "Clear focus", onclick: () => { state.focus = null; renderDock(); } }, icon("x"))) : null,
    previewChip ? el("div", { class: "suggestions" }, previewChip) : null,
    suggestions.length ? el("div", { class: "suggestions", role: "list" }, suggestions.map((s) => el("button", { class: "chip suggestion", role: "listitem", onclick: () => runIntent(s, "tap") }, s))) : null,
    el("form", { class: "dock-form", onsubmit: (e) => { e.preventDefault(); submit("text"); } },
      el("button", { type: "button", id: "mic", class: `icon-btn mic ${voice.listening ? "listening" : ""}`, "aria-label": voice.listening ? "Stop listening" : "Speak", "aria-pressed": String(voice.listening), onclick: toggleVoice }, icon("mic")),
      box,
      el("button", { type: "submit", class: "icon-btn send", "aria-label": "Send", disabled: !!b }, icon("send")))].filter(Boolean));
  autoGrow(box);
  if (hadFocus) box.focus();
}

function autoGrow(t) { t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight, 160)}px`; }

function submit(mode) {
  const box = $("#intent");
  const text = box.value.trim();
  if (!text || state.busy) return;
  box.value = "";
  runIntent(text, mode);
}

async function toggleVoice() {
  if (!voice.supported) return toast("Voice input isn't supported in this browser. Try Chrome or Safari.");
  if (voice.listening) { voice.stop(); renderDock(); return; }
  const box = $("#intent");
  const p = voice.listen({ onInterim: (t) => { box.value = t; autoGrow(box); } });
  renderDock();
  try {
    const text = await p;
    renderDock();
    if (text) { $("#intent").value = ""; runIntent(text, "voice"); }
  } catch (e) { toast(e.message); renderDock(); }
}

intents.on(({ text, mode }) => runIntent(text, mode));

// ------------------------------------------------------------ the core loop: intent -> shape
async function runIntent(text, inputMode = "text", { plan = null, skipPreview = false, source = null } = {}) {
  if (state.busy) return;
  const space = source ? null : currentSpace(); // "make a list from this" starts a NEW space from the current one
  if (source) skipPreview = true;
  if (!space && settings.previewFirst && !plan && !skipPreview) return startPlan(text, inputMode);
  const abort = new AbortController();
  const focus = space ? state.focus : null;
  state.busy = { intent: text, shape: space ? store.current(space).shape : null, title: space ? store.current(space).title : null, phase: PHASES.null[0], started: Date.now(), abort, spaceId: space?.id };
  state.lastError = null;

  let tick = 0;
  const phaseTimer = setInterval(() => {
    const list = PHASES[state.busy?.shape] || PHASES.null;
    tick++;
    state.busy.phase = list[Math.min(list.length - 1, Math.floor(tick / 3))] + (tick > 12 ? ` ${Math.round((Date.now() - state.busy.started) / 1000)}s` : "");
    const p = $("#phase"); if (p) p.textContent = state.busy.phase;
  }, 1000);

  if (!space) go("#/forming"); else { state.focus = null; render(); }

  try {
    if (plan) { state.busy.shape = plan.shape; state.busy.title = plan.title; }
    const ws = await callShape({ intent: text, workspace: space ? store.current(space) : null, focus, inputMode, plan, source }, (evt) => {
      const b = state.busy; if (!b) return;
      let changed = false;
      if (evt.shape && evt.shape !== b.shape) { b.shape = evt.shape; changed = true; }
      if (evt.title && evt.title !== b.title && !space) { b.title = evt.title; changed = true; }
      if (changed && state.route.name === "forming") renderMain();
    }, abort.signal);

    if (space) {
      const before = store.current(space);
      store.commit(space, ws, { by: "claude", note: ws.changeNote || "Updated", instruction: text });
      state.changed = diffIds(before, ws);
      state.busy = null;
      render();
      toast(ws.changeNote || "Updated", 5000, { label: "Undo", run: () => step(space, -1) });
      if (inputMode === "voice" && settings.speakAfterVoice) speak(ws.changeNote);
      learn(ws);
      document.querySelector(".just-changed")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      const created = store.create(ws, { intent: text });
      state.busy = null;
      state.plan = null;
      go(`#/s/${created.id}`);
      if (inputMode === "voice" && settings.speakAfterVoice) speak(ws.summary);
      learn(ws);
    }
  } catch (e) {
    const cancelled = e.name === "AbortError";
    state.busy = null;
    if (space) { render(); toast(cancelled ? "Stopped" : e.message, 5000); }
    else if (cancelled) go("#/");
    else { state.lastError = { intent: text, message: e.message }; renderMain(); renderDock(); }
  } finally {
    clearInterval(phaseTimer);
  }
}

// ------------------------------------------------------------ memory: learn lasting preferences
function learn(ws) {
  if (settings.learn !== "auto") return; // "ask" shows a card in the space; "off" ignores
  const added = (ws.remember || []).map((t) => memoryStore.add(t, "claude")).filter(Boolean);
  if (added.length) toast(`Remembered: ${added.map((m) => m.text).join(", ")}`, 5000, { label: "Undo", run: () => { added.forEach((m) => memoryStore.remove(m.id)); renderRail(); } });
  renderRail();
}

// ------------------------------------------------------------ preview layout first
async function startPlan(intent, inputMode, note = "") {
  state.plan?.abort?.abort();
  const abort = new AbortController();
  state.plan = { intent, inputMode, loading: true, error: null, plan: null, note, abort };
  go("#/plan");
  renderMain(); renderDock();
  try {
    const plan = await callPropose({ intent, note, inputMode }, abort.signal);
    if (state.plan?.abort !== abort) return;
    state.plan.plan = plan; state.plan.loading = false; state.plan.note = "";
  } catch (e) {
    if (e.name === "AbortError" || state.plan?.abort !== abort) return;
    state.plan.loading = false; state.plan.error = e.message;
  }
  if (state.route.name === "plan") { renderMain(); renderDock(); }
}
const planHandlers = {
  update: () => { const y = window.scrollY; renderMain(); window.scrollTo(0, y); },
  build: () => {
    const p = state.plan; if (!p?.plan) return;
    const plan = { ...p.plan, note: p.note || "" };
    runIntent(p.intent, p.inputMode, { plan });
  },
  resketch: () => {
    const p = state.plan; if (!p) return;
    const edits = p.plan ? `Start from this edited plan: ${JSON.stringify({ shape: p.plan.shape, outline: p.plan.outline.map((o) => o.label), assumptions: p.plan.assumptions, answer: p.plan.answer || undefined })}. ` : "";
    startPlan(p.intent, p.inputMode, `${edits}${p.note || ""}`.trim());
  },
  skip: () => { const p = state.plan; state.plan = null; runIntent(p.intent, p.inputMode, { skipPreview: true }); },
  cancel: () => { state.plan?.abort?.abort(); state.plan = null; go("#/"); },
};

// Which items did Claude touch? Used to glow them so its changes are legible at a glance.
function diffIds(a, b) {
  const out = new Set();
  if (a.shape !== b.shape) return out;
  const pa = a[a.shape], pb = b[b.shape];
  for (const key of ["stops", "ingredients", "steps", "sections", "cards", "blocks"]) {
    if (!Array.isArray(pb?.[key])) continue;
    const old = new Map((pa?.[key] || []).map((x) => [x.id, JSON.stringify(strip(x))]));
    for (const item of pb[key]) if (old.get(item.id) !== JSON.stringify(strip(item))) out.add(item.id);
  }
  return out;
}
const strip = (x) => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith("_")));

// ------------------------------------------------------------ toast with optional action
function toast(msg, ms = 2800, action) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const t = el("div", { class: "toast", role: "status" }, el("span", {}, msg), action && el("button", { class: "chip", onclick: () => { action.run(); t.remove(); } }, action.label));
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add("show"));
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, ms);
}

// ------------------------------------------------------------ keyboard + boot
addEventListener("keydown", (e) => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); $("#intent")?.focus(); }
  if (e.key === "z" && (e.metaKey || e.ctrlKey) && !typing) { const s = currentSpace(); if (s) { e.preventDefault(); step(s, e.shiftKey ? 1 : -1); } }
});

health().then((h) => {
  if (h.access === false) state.locked = true;
  if (state.route.name === "desk") renderMain();
});
// Installable PWA wherever the page is a secure context (HTTPS, or localhost via USB port-forwarding).
if ("serviceWorker" in navigator && window.isSecureContext && !window.Capacitor?.isNativePlatform?.()) navigator.serviceWorker.register("/sw.js").catch(() => {});
onRoute();
